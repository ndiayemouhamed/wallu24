package sn.walloo.iam.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Accès à {@code iam.account} et aux droits effectifs d'un compte. */
@Component
class CompteJdbc {

    enum Statut { ACTIF, INACTIF, SUPPRIME }

    record Compte(UUID id, UUID operateurId, String telephone, String pinHash, String login, String passwordHash,
                  Statut statut, int echecsConsecutifs, Instant bloqueJusquA) {

        boolean bloqueA(Instant instant) {
            return bloqueJusquA != null && bloqueJusquA.isAfter(instant);
        }
    }

    private static final String COLONNES = """
            id, operateur_id, telephone, pin_hash, login, password_hash, statut, echecs_consecutifs, bloque_jusqu_a
            """;

    private final JdbcClient jdbc;

    CompteJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Verrouille la ligne jusqu'à la fin de la transaction (compteur d'échecs). */
    Optional<Compte> parTelephonePourMiseAJour(String telephone) {
        return jdbc.sql("SELECT " + COLONNES + " FROM iam.account WHERE telephone = :t FOR UPDATE")
                .param("t", telephone).query(CompteJdbc::compte).optional();
    }

    /** Login insensible à la casse ; verrouille la ligne jusqu'à la fin de la transaction. */
    Optional<Compte> parLoginPourMiseAJour(String login) {
        return jdbc.sql("SELECT " + COLONNES + " FROM iam.account WHERE lower(login) = lower(:l) FOR UPDATE")
                .param("l", login).query(CompteJdbc::compte).optional();
    }

    /** Verrouille la ligne jusqu'à la fin de la transaction (compteur d'échecs). */
    Optional<Compte> parIdPourMiseAJour(UUID id) {
        return jdbc.sql("SELECT " + COLONNES + " FROM iam.account WHERE id = :id FOR UPDATE")
                .param("id", id).query(CompteJdbc::compte).optional();
    }

    Optional<Compte> parId(UUID id) {
        return jdbc.sql("SELECT " + COLONNES + " FROM iam.account WHERE id = :id")
                .param("id", id).query(CompteJdbc::compte).optional();
    }

    /** Prénom et nom d'un compte client ; vide pour un compte sans fiche client. */
    Optional<String[]> identiteClient(UUID compte) {
        return jdbc.sql("SELECT prenom, nom FROM iam.client WHERE account_id = :a").param("a", compte)
                .query((rs, n) -> new String[] {rs.getString("prenom"), rs.getString("nom")}).optional();
    }

    boolean telephoneExiste(String telephone) {
        return jdbc.sql("SELECT count(*) FROM iam.account WHERE telephone = :t")
                .param("t", telephone).query(Long.class).single() > 0;
    }

    boolean loginExiste(String login) {
        return jdbc.sql("SELECT count(*) FROM iam.account WHERE lower(login) = lower(:l)")
                .param("l", login).query(Long.class).single() > 0;
    }

    void enregistrerEchec(UUID id, int echecs, Instant bloqueJusquA, Instant maintenant) {
        jdbc.sql("""
                UPDATE iam.account SET echecs_consecutifs = :e, bloque_jusqu_a = :b, modifie_le = :m WHERE id = :id
                """).param("e", echecs).param("b", utc(bloqueJusquA)).param("m", utc(maintenant)).param("id", id).update();
    }

    void reinitialiserEchecs(UUID id, Instant maintenant) {
        jdbc.sql("""
                UPDATE iam.account SET echecs_consecutifs = 0, bloque_jusqu_a = NULL, modifie_le = :m
                WHERE id = :id AND (echecs_consecutifs <> 0 OR bloque_jusqu_a IS NOT NULL)
                """).param("m", utc(maintenant)).param("id", id).update();
    }

    /** Nouveau code secret (déjà haché) ; remet à zéro le compteur d'échecs. */
    void changerPin(UUID id, String pinHash, Instant maintenant) {
        jdbc.sql("""
                UPDATE iam.account SET pin_hash = :p, echecs_consecutifs = 0, bloque_jusqu_a = NULL, modifie_le = :m
                WHERE id = :id AND telephone IS NOT NULL
                """).param("p", pinHash).param("m", utc(maintenant)).param("id", id).update();
    }

    /**
     * Compte supprimé par son titulaire : numéro libéré (gardé à part pour les contrats archivés),
     * code secret effacé, statut SUPPRIME.
     */
    void supprimer(UUID id, Instant maintenant) {
        jdbc.sql("""
                UPDATE iam.account SET statut = 'SUPPRIME', supprime_le = :m, telephone_archive = telephone,
                       telephone = NULL, pin_hash = NULL, echecs_consecutifs = 0, bloque_jusqu_a = NULL, modifie_le = :m
                WHERE id = :id AND statut <> 'SUPPRIME'
                """).param("m", utc(maintenant)).param("id", id).update();
    }

    /** Numéro du compte, ou celui qu'il avait avant sa suppression. */
    Optional<String> telephoneOuArchive(UUID id) {
        return jdbc.sql("SELECT coalesce(telephone, telephone_archive) FROM iam.account WHERE id = :id")
                .param("id", id).query(String.class).optional();
    }

    /** Crée un compte ; les secrets doivent déjà être hachés. */
    UUID creer(UUID operateurId, String telephone, String pinHash, String login, String passwordHash) {
        return jdbc.sql("""
                INSERT INTO iam.account (operateur_id, telephone, pin_hash, login, password_hash)
                VALUES (:o, :t, :p, :l, :m) RETURNING id
                """).param("o", operateurId).param("t", telephone).param("p", pinHash)
                .param("l", login).param("m", passwordHash).query(UUID.class).single();
    }

    void attribuerProfil(UUID compte, String profil) {
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p) ON CONFLICT DO NOTHING")
                .param("a", compte).param("p", profil).update();
    }

    List<String> profils(UUID compte) {
        return jdbc.sql("SELECT profile_code FROM iam.account_profile WHERE account_id = :a ORDER BY profile_code")
                .param("a", compte).query(String.class).list();
    }

    /** Permissions effectives : union des permissions des rôles des profils du compte. */
    List<String> permissions(UUID compte) {
        return jdbc.sql("""
                SELECT DISTINCT rp.permission_code
                FROM iam.account_profile ap
                JOIN iam.profile_role pr ON pr.profile_code = ap.profile_code
                JOIN iam.role_permission rp ON rp.role_code = pr.role_code
                WHERE ap.account_id = :a
                ORDER BY rp.permission_code
                """).param("a", compte).query(String.class).list();
    }

    private static Compte compte(ResultSet rs, int ligne) throws SQLException {
        var bloque = rs.getObject("bloque_jusqu_a", OffsetDateTime.class);
        return new Compte(
                rs.getObject("id", UUID.class),
                rs.getObject("operateur_id", UUID.class),
                rs.getString("telephone"),
                rs.getString("pin_hash"),
                rs.getString("login"),
                rs.getString("password_hash"),
                Statut.valueOf(rs.getString("statut")),
                rs.getInt("echecs_consecutifs"),
                bloque == null ? null : bloque.toInstant());
    }

    static OffsetDateTime utc(Instant instant) {
        return instant == null ? null : instant.atOffset(ZoneOffset.UTC);
    }
}
