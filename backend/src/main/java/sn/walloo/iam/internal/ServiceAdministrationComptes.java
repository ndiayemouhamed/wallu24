package sn.walloo.iam.internal;

import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.AdministrationComptes;

/** Comptes du back office (BO-T10) : création, profil, activation, mot de passe provisoire. */
@Service
class ServiceAdministrationComptes implements AdministrationComptes {

    /** Sans caractères ambigus (0/O, 1/l/I) ; 16 caractères ≈ 90 bits. */
    private static final char[] ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789-".toCharArray();
    private static final int LONGUEUR_PROVISOIRE = 16;
    private static final SecureRandom HASARD = new SecureRandom();

    private final JdbcClient jdbc;
    private final PasswordEncoder encodeur;
    private final Horloge horloge;
    private final JournalAudit journal;

    ServiceAdministrationComptes(JdbcClient jdbc, PasswordEncoder encodeur, Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.encodeur = encodeur;
        this.horloge = horloge;
        this.journal = journal;
    }

    private static final String SELECT = """
            SELECT a.id, a.login, a.nom_affiche, a.email, a.operateur_id, a.statut, a.cree_le,
                   coalesce((SELECT string_agg(profile_code, ',' ORDER BY profile_code) FROM iam.account_profile p
                             WHERE p.account_id = a.id), '') AS profils
            FROM iam.account a
            """;

    /** Comptes du back office : avec un login, sans profil CLIENT. */
    private static final String BACK_OFFICE = """
            a.login IS NOT NULL AND NOT EXISTS (SELECT 1 FROM iam.account_profile p WHERE p.account_id = a.id AND p.profile_code = 'CLIENT')
            """;

    @Override
    @Transactional(readOnly = true)
    public PageComptes lister(boolean tous, UUID operateurId, String recherche, int page, int taille) {
        var where = new StringBuilder(" WHERE " + BACK_OFFICE);
        var params = new HashMap<String, Object>();
        if (!tous) {
            where.append(" AND a.operateur_id = :o");
            params.put("o", operateurId);
        }
        if (recherche != null && !recherche.isBlank()) {
            where.append(" AND (lower(a.login) LIKE :q OR lower(coalesce(a.nom_affiche, '')) LIKE :q OR lower(coalesce(a.email, '')) LIKE :q)");
            params.put("q", "%" + recherche.strip().toLowerCase().replace("%", "").replace("_", "") + "%");
        }
        var total = jdbc.sql("SELECT count(*) FROM iam.account a" + where).params(params).query(Long.class).single();
        params.put("limite", taille);
        params.put("decalage", (long) page * taille);
        var contenu = jdbc.sql(SELECT + where + " ORDER BY lower(a.login) LIMIT :limite OFFSET :decalage").params(params)
                .query(ServiceAdministrationComptes::compte).list();
        return new PageComptes(contenu, total);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<CompteBackOffice> lire(UUID id) {
        return jdbc.sql(SELECT + " WHERE a.id = :id AND " + BACK_OFFICE).param("id", id).query(ServiceAdministrationComptes::compte).optional();
    }

    @Override
    public boolean loginPris(String login) {
        return jdbc.sql("SELECT count(*) FROM iam.account WHERE lower(login) = lower(:l)").param("l", login).query(Long.class).single() > 0;
    }

    @Override
    @Transactional
    public CompteCree creer(UUID operateurId, String login, String nom, String email, String profil, UUID auteur) {
        var motDePasse = provisoire();
        var id = jdbc.sql("""
                INSERT INTO iam.account (operateur_id, login, password_hash, nom_affiche, email) VALUES (:o, :l, :h, :n, :e) RETURNING id
                """).param("o", operateurId).param("l", login).param("h", encodeur.encode(motDePasse)).param("n", nom).param("e", email)
                .query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        auditer("IAM.COMPTE_CREE", auteur, operateurId, id, Map.of("login", login, "profil", profil));
        return new CompteCree(lire(id).orElseThrow(), motDePasse);
    }

    @Override
    @Transactional
    public CompteBackOffice modifier(UUID id, String nom, String email, String profil, boolean actif, UUID auteur) {
        var avant = lire(id).orElseThrow();
        var maintenant = utc(horloge.maintenant());
        jdbc.sql("""
                UPDATE iam.account SET nom_affiche = :n, email = :e, statut = :s, modifie_le = :m,
                       desactive_le = CASE WHEN :s = 'INACTIF' THEN coalesce(desactive_le, :m) END,
                       desactive_par = CASE WHEN :s = 'INACTIF' THEN coalesce(desactive_par, :a) END
                WHERE id = :id
                """).param("n", nom).param("e", email).param("s", actif ? "ACTIF" : "INACTIF").param("m", maintenant)
                .param("a", auteur).param("id", id).update();
        if (!avant.profils().equals(List.of(profil))) {
            jdbc.sql("DELETE FROM iam.account_profile WHERE account_id = :a").param("a", id).update();
            jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        }
        if (!actif) {
            revoquerSessions(id);
        }
        auditer("IAM.COMPTE_MODIFIE", auteur, avant.operateurId(), id, Map.of("profil", profil, "actif", actif));
        return lire(id).orElseThrow();
    }

    @Override
    @Transactional
    public String reinitialiserMotDePasse(UUID id, UUID auteur) {
        var compte = lire(id).orElseThrow();
        var motDePasse = provisoire();
        jdbc.sql("""
                UPDATE iam.account SET password_hash = :h, echecs_consecutifs = 0, bloque_jusqu_a = NULL, modifie_le = :m WHERE id = :id
                """).param("h", encodeur.encode(motDePasse)).param("m", utc(horloge.maintenant())).param("id", id).update();
        revoquerSessions(id);
        auditer("IAM.MOT_DE_PASSE_REINITIALISE", auteur, compte.operateurId(), id, Map.of("login", compte.login()));
        return motDePasse;
    }

    /** Ferme toutes les sessions (refresh tokens) ; les jetons d'accès sont refusés dès que le compte est inactif. */
    int revoquerSessions(UUID compte) {
        return jdbc.sql("UPDATE iam.refresh_token SET revoque_le = :q WHERE account_id = :a AND revoque_le IS NULL")
                .param("q", utc(horloge.maintenant())).param("a", compte).update();
    }

    static String provisoire() {
        var c = new char[LONGUEUR_PROVISOIRE];
        for (int i = 0; i < c.length; i++) {
            c[i] = ALPHABET[HASARD.nextInt(ALPHABET.length)];
        }
        return new String(c);
    }

    private void auditer(String action, UUID auteur, UUID operateur, UUID cible, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(auteur, operateur).surCible("compte", cible.toString()).avecDetails(details));
    }

    private static CompteBackOffice compte(ResultSet rs, int n) throws SQLException {
        var profils = rs.getString("profils");
        return new CompteBackOffice(rs.getObject("id", UUID.class), rs.getString("login"), rs.getString("nom_affiche"),
                rs.getString("email"), rs.getObject("operateur_id", UUID.class),
                profils.isEmpty() ? List.of() : Arrays.asList(profils.split(",")), "ACTIF".equals(rs.getString("statut")),
                rs.getObject("cree_le", OffsetDateTime.class).toInstant());
    }

    static OffsetDateTime utc(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
