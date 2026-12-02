package sn.walloo.souscription.internal;

import static sn.walloo.souscription.internal.DevisJdbc.utc;

import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.Parametres;
import sn.walloo.iam.api.Clients;

/**
 * Codes promo et parrainage (décisions du 02/12/2026).
 *
 * <ul>
 *   <li>Un code promo est un pourcentage, valable entre deux dates, qui réduit uniquement les frais
 *       d'opération de Walloo24. Une utilisation par client, plafond total facultatif, pas de cumul.</li>
 *   <li>Le client ajoute un code à son compte ; le meilleur code disponible s'applique au devis suivant
 *       et compte comme utilisé quand ce devis est payé.</li>
 *   <li>Parrainage : chaque client a un code ; un nouveau client (aucun contrat payé) le saisit comme un
 *       code promo. À la première souscription payée du filleul, le parrain reçoit un code promo
 *       personnel ({@value #POURCENTAGE_PARRAINAGE}, {@value #VALIDITE_PARRAINAGE}). Rien pour le filleul.</li>
 * </ul>
 */
@Service
class ServiceCodesPromo {

    static final String POURCENTAGE_PARRAINAGE = "parrainage.pourcentage";
    static final String VALIDITE_PARRAINAGE = "parrainage.validite-jours";
    static final int POURCENTAGE_PARRAINAGE_DEFAUT = 50;
    static final int VALIDITE_PARRAINAGE_DEFAUT = 90;
    private static final DateTimeFormatter JOUR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    enum StatutCode { DISPONIBLE, UTILISE, EXPIRE, A_VENIR, EPUISE }

    record CodeClient(String code, String libelle, int pourcentage, LocalDate debut, LocalDate fin, StatutCode statut, Instant utiliseLe) {}

    /** Résultat de l'ajout d'un code par le client. */
    record Ajout(String type, String message, CodeClient code) {}

    /** Réduction calculée pour un devis. */
    record Remise(String code, int pourcentage, long montant) {}

    record Filleul(String prenom, String initiale, String statut, Instant le) {}

    record Parrainage(String code, int pourcentage, int validiteJours, List<Filleul> filleuls) {}

    record CodePromo(String code, String libelle, int pourcentage, LocalDate debut, LocalDate fin, Integer maxUtilisations,
                     boolean actif, String origine, int ajouts, int utilisations, int version, Instant creeLe) {}

    record ReglagesParrainage(int pourcentage, int validiteJours) {}

    private final JdbcClient jdbc;
    private final Horloge horloge;
    private final Parametres parametres;
    private final Clients clients;
    private final JournalAudit journal;
    private final SecureRandom aleatoire = new SecureRandom();

    ServiceCodesPromo(JdbcClient jdbc, Horloge horloge, Parametres parametres, Clients clients, JournalAudit journal) {
        this.jdbc = jdbc;
        this.horloge = horloge;
        this.parametres = parametres;
        this.clients = clients;
        this.journal = journal;
    }

    // ---------- Client ----------

    /** Code promo ou code de parrainage saisi par le client dans l'application. */
    @Transactional
    Ajout ajouter(UUID client, String saisie) {
        var code = normaliser(saisie);
        var promo = parCode(code);
        if (promo.isPresent()) {
            return ajouterPromo(client, promo.get());
        }
        var parrain = jdbc.sql("SELECT client_id FROM souscription.code_parrainage WHERE code = :c").param("c", code)
                .query(UUID.class).optional();
        if (parrain.isPresent()) {
            return devenirFilleul(client, parrain.get());
        }
        throw invalide("Ce code n'existe pas. Vérifiez l'orthographe.");
    }

    @Transactional(readOnly = true)
    List<CodeClient> codesDuClient(UUID client) {
        var jour = horloge.aujourdhui();
        return jdbc.sql("""
                SELECT p.code, p.libelle, p.pourcentage, p.debut, p.fin, p.actif, p.max_utilisations, c.utilise_le,
                       (SELECT count(*) FROM souscription.code_promo_client u WHERE u.code = p.code AND u.utilise_le IS NOT NULL) AS utilisations
                FROM souscription.code_promo_client c JOIN souscription.code_promo p ON p.code = c.code
                WHERE c.client_id = :c ORDER BY c.utilise_le IS NOT NULL, p.fin, p.code
                """).param("c", client).query((rs, n) -> codeClient(rs, jour)).list();
    }

    /** Meilleur code disponible du client, appliqué aux frais d'opération d'un nouveau devis. */
    Optional<Remise> remisePour(UUID client, long fraisOperation) {
        if (fraisOperation <= 0) {
            return Optional.empty();
        }
        return jdbc.sql("""
                SELECT p.code, p.pourcentage FROM souscription.code_promo_client c
                JOIN souscription.code_promo p ON p.code = c.code
                WHERE c.client_id = :c AND c.utilise_le IS NULL AND p.actif AND :j BETWEEN p.debut AND p.fin
                  AND (p.max_utilisations IS NULL OR p.max_utilisations >
                       (SELECT count(*) FROM souscription.code_promo_client u WHERE u.code = p.code AND u.utilise_le IS NOT NULL))
                ORDER BY p.pourcentage DESC, p.fin, p.code LIMIT 1
                """).param("c", client).param("j", horloge.aujourdhui())
                .query((rs, n) -> {
                    var pourcentage = rs.getInt("pourcentage");
                    return new Remise(rs.getString("code"), pourcentage, Math.min(fraisOperation, Math.round(fraisOperation * pourcentage / 100.0)));
                }).optional();
    }

    /**
     * Devis payé : son code promo compte comme utilisé ; si c'est la première souscription payée
     * d'un filleul, son parrain reçoit sa récompense.
     */
    void apresPaiement(UUID devisId) {
        var devis = jdbc.sql("SELECT client_id, remise_code FROM souscription.devis WHERE id = :d").param("d", devisId)
                .query((rs, n) -> new Object[] {rs.getObject("client_id", UUID.class), rs.getString("remise_code")}).single();
        var client = (UUID) devis[0];
        var maintenant = horloge.maintenant();
        if (devis[1] != null) {
            jdbc.sql("""
                    UPDATE souscription.code_promo_client SET utilise_le = :le, devis_id = :d
                    WHERE code = :code AND client_id = :c AND utilise_le IS NULL
                    """).param("le", utc(maintenant)).param("d", devisId).param("code", devis[1]).param("c", client).update();
        }
        var parrain = jdbc.sql("SELECT parrain_id FROM souscription.parrainage WHERE filleul_id = :f AND recompense_le IS NULL FOR UPDATE")
                .param("f", client).query(UUID.class).optional();
        if (parrain.isEmpty()) {
            return;
        }
        var payes = jdbc.sql("SELECT count(*) FROM souscription.contrat WHERE client_id = :c AND paye_le IS NOT NULL")
                .param("c", client).query(Long.class).single();
        if (payes != 1) {
            return;
        }
        var reglages = reglagesParrainage();
        var jour = horloge.aujourdhui();
        var prenom = clients.identite(client).prenom();
        var code = codeUnique("PARR-", 6);
        jdbc.sql("""
                INSERT INTO souscription.code_promo (code, libelle, pourcentage, debut, fin, max_utilisations, actif, origine,
                    beneficiaire_id, cree_le)
                VALUES (:code, :lib, :p, :debut, :fin, 1, true, 'PARRAINAGE', :b, :le)
                """).param("code", code).param("lib", ("Parrainage " + (prenom == null ? "" : prenom)).strip())
                .param("p", reglages.pourcentage()).param("debut", jour).param("fin", jour.plusDays(reglages.validiteJours()))
                .param("b", parrain.get()).param("le", utc(maintenant)).update();
        jdbc.sql("INSERT INTO souscription.code_promo_client (code, client_id, ajoute_le) VALUES (:code, :c, :le)")
                .param("code", code).param("c", parrain.get()).param("le", utc(maintenant)).update();
        jdbc.sql("UPDATE souscription.parrainage SET recompense_code = :code, recompense_le = :le WHERE filleul_id = :f")
                .param("code", code).param("le", utc(maintenant)).param("f", client).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.PARRAIN_RECOMPENSE").parActeur(client, null)
                .surCible("compte", parrain.get().toString()).avecDetails(Map.of("code", code, "pourcentage", reglages.pourcentage())));
    }

    /** Code de parrainage du client (créé à la première demande), réglages et filleuls. */
    @Transactional
    Parrainage parrainage(UUID client) {
        var code = jdbc.sql("SELECT code FROM souscription.code_parrainage WHERE client_id = :c").param("c", client)
                .query(String.class).optional().orElseGet(() -> creerCodeParrainage(client));
        var filleuls = jdbc.sql("""
                SELECT filleul_id, cree_le, recompense_le FROM souscription.parrainage WHERE parrain_id = :c ORDER BY cree_le DESC
                """).param("c", client).query((rs, n) -> {
                    var id = rs.getObject("filleul_id", UUID.class);
                    var recompense = rs.getObject("recompense_le", OffsetDateTime.class);
                    var identite = clients.identite(id);
                    var nom = identite.nom() == null || identite.nom().isBlank() ? "" : identite.nom().strip().substring(0, 1).toUpperCase(Locale.ROOT) + ".";
                    return new Filleul(identite.prenom(), nom, recompense == null ? "INSCRIT" : "RECOMPENSE",
                            (recompense == null ? rs.getObject("cree_le", OffsetDateTime.class) : recompense).toInstant());
                }).list();
        var r = reglagesParrainage();
        return new Parrainage(code, r.pourcentage(), r.validiteJours(), filleuls);
    }

    /** Compte supprimé : ses codes et son parrainage disparaissent (les récompenses déjà données restent). */
    void oublierClient(UUID client) {
        jdbc.sql("DELETE FROM souscription.code_promo_client WHERE client_id = :c AND utilise_le IS NULL").param("c", client).update();
        jdbc.sql("DELETE FROM souscription.code_parrainage WHERE client_id = :c").param("c", client).update();
        jdbc.sql("DELETE FROM souscription.parrainage WHERE filleul_id = :c AND recompense_le IS NULL").param("c", client).update();
    }

    // ---------- Back office ----------

    @Transactional(readOnly = true)
    List<CodePromo> lister() {
        return jdbc.sql(SELECT_BO + " WHERE p.origine = 'PROMO' ORDER BY p.fin DESC, p.code").query(ServiceCodesPromo::codePromo).list();
    }

    @Transactional
    CodePromo creer(String saisie, String libelle, int pourcentage, LocalDate debut, LocalDate fin, Integer max, boolean actif, UUID auteur) {
        var code = normaliser(saisie);
        verifierDates(debut, fin);
        if (jdbc.sql("SELECT EXISTS (SELECT 1 FROM souscription.code_parrainage WHERE code = :c)").param("c", code).query(Boolean.class).single()) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce code est déjà celui d'un parrain.", "code", "déjà utilisé");
        }
        try {
            jdbc.sql("""
                    INSERT INTO souscription.code_promo (code, libelle, pourcentage, debut, fin, max_utilisations, actif, origine, cree_le, cree_par)
                    VALUES (:code, :lib, :p, :debut, :fin, :max, :actif, 'PROMO', :le, :a)
                    """).param("code", code).param("lib", libelle.strip()).param("p", pourcentage).param("debut", debut).param("fin", fin)
                    .param("max", max).param("actif", actif).param("le", utc(horloge.maintenant())).param("a", auteur).update();
        } catch (DuplicateKeyException doublon) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce code existe déjà.", "code", "déjà utilisé");
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CODE_PROMO_CREE").parActeur(auteur, null).surCible("code_promo", code)
                .avecDetails(Map.of("pourcentage", pourcentage, "debut", debut.toString(), "fin", fin.toString())));
        return lire(code);
    }

    @Transactional
    CodePromo modifier(String code, String libelle, int pourcentage, LocalDate debut, LocalDate fin, Integer max, boolean actif,
                       int version, UUID auteur) {
        verifierDates(debut, fin);
        var n = jdbc.sql("""
                UPDATE souscription.code_promo SET libelle = :lib, pourcentage = :p, debut = :debut, fin = :fin,
                    max_utilisations = :max, actif = :actif, version = version + 1
                WHERE code = :code AND origine = 'PROMO' AND version = :v
                """).param("lib", libelle.strip()).param("p", pourcentage).param("debut", debut).param("fin", fin).param("max", max)
                .param("actif", actif).param("code", code).param("v", version).update();
        if (n == 0) {
            lireOuIntrouvable(code);
            throw new ErreurMetier(CodeErreur.CONFLIT_VERSION, "Ce code a été modifié entre-temps : rechargez la page.");
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CODE_PROMO_MODIFIE").parActeur(auteur, null).surCible("code_promo", code)
                .avecDetails(Map.of("pourcentage", pourcentage, "actif", actif)));
        return lire(code);
    }

    ReglagesParrainage reglagesParrainage() {
        return new ReglagesParrainage(parametres.entier(POURCENTAGE_PARRAINAGE, POURCENTAGE_PARRAINAGE_DEFAUT),
                parametres.entier(VALIDITE_PARRAINAGE, VALIDITE_PARRAINAGE_DEFAUT));
    }

    @Transactional
    ReglagesParrainage modifierReglages(int pourcentage, int validiteJours, UUID auteur) {
        parametres.ecrire(POURCENTAGE_PARRAINAGE, Integer.toString(pourcentage), auteur);
        parametres.ecrire(VALIDITE_PARRAINAGE, Integer.toString(validiteJours), auteur);
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.PARRAINAGE_REGLE").parActeur(auteur, null)
                .avecDetails(Map.of("pourcentage", pourcentage, "validiteJours", validiteJours)));
        return reglagesParrainage();
    }

    // ---------- Interne ----------

    private Ajout ajouterPromo(UUID client, CodeBrut p) {
        var jour = horloge.aujourdhui();
        if ("PARRAINAGE".equals(p.origine()) && !client.equals(p.beneficiaire())) {
            throw invalide("Ce code n'existe pas. Vérifiez l'orthographe.");
        }
        if (!p.actif() || jour.isAfter(p.fin())) {
            throw invalide("Ce code a expiré.");
        }
        if (jour.isBefore(p.debut())) {
            throw invalide("Ce code sera valable à partir du " + p.debut().format(JOUR) + ".");
        }
        if (p.max() != null && p.utilisations() >= p.max()) {
            throw invalide("Ce code n'est plus disponible : il a déjà servi le nombre de fois prévu.");
        }
        try {
            jdbc.sql("INSERT INTO souscription.code_promo_client (code, client_id, ajoute_le) VALUES (:code, :c, :le)")
                    .param("code", p.code()).param("c", client).param("le", utc(horloge.maintenant())).update();
        } catch (DuplicateKeyException doublon) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Vous avez déjà ajouté ce code.", "code", "déjà ajouté");
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CODE_PROMO_AJOUTE").parActeur(client, null).surCible("code_promo", p.code()));
        var ajoute = codesDuClient(client).stream().filter(c -> c.code().equals(p.code())).findFirst().orElseThrow();
        return new Ajout("PROMO", "Code ajouté : -" + p.pourcentage() + " % sur les frais d'opération de votre prochain paiement.", ajoute);
    }

    private Ajout devenirFilleul(UUID client, UUID parrain) {
        if (parrain.equals(client)) {
            throw invalide("C'est votre propre code : partagez-le avec vos proches.");
        }
        if (jdbc.sql("SELECT EXISTS (SELECT 1 FROM souscription.parrainage WHERE filleul_id = :c)").param("c", client).query(Boolean.class).single()) {
            throw invalide("Vous avez déjà un parrain.");
        }
        if (jdbc.sql("SELECT EXISTS (SELECT 1 FROM souscription.contrat WHERE client_id = :c AND paye_le IS NOT NULL)")
                .param("c", client).query(Boolean.class).single()) {
            throw invalide("Le parrainage est réservé aux nouveaux clients, avant leur première souscription.");
        }
        jdbc.sql("INSERT INTO souscription.parrainage (filleul_id, parrain_id, cree_le) VALUES (:f, :p, :le)")
                .param("f", client).param("p", parrain).param("le", utc(horloge.maintenant())).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.FILLEUL_INSCRIT").parActeur(client, null).surCible("compte", parrain.toString()));
        var identite = clients.identite(parrain);
        var qui = identite.prenom() == null || identite.prenom().isBlank() ? "votre parrain" : identite.prenom().strip();
        return new Ajout("PARRAINAGE", "Vous êtes parrainé par " + qui + " : il sera récompensé à votre première souscription.", null);
    }

    private String creerCodeParrainage(UUID client) {
        var prenom = clients.identite(client).prenom();
        var lettres = prenom == null ? "" : java.text.Normalizer.normalize(prenom, java.text.Normalizer.Form.NFD)
                .replaceAll("[^A-Za-z]", "").toUpperCase(Locale.ROOT);
        var base = lettres.isEmpty() ? "W24" : lettres.substring(0, Math.min(6, lettres.length()));
        for (var essai = 0; essai < 20; essai++) {
            var code = base + (10 + aleatoire.nextInt(essai < 10 ? 90 : 9990));
            if (parCode(code).isPresent()) {
                continue;
            }
            var n = jdbc.sql("""
                    INSERT INTO souscription.code_parrainage (client_id, code, cree_le) VALUES (:c, :code, :le)
                    ON CONFLICT DO NOTHING
                    """).param("c", client).param("code", code).param("le", utc(horloge.maintenant())).update();
            if (n == 1) {
                return code;
            }
            var existant = jdbc.sql("SELECT code FROM souscription.code_parrainage WHERE client_id = :c").param("c", client)
                    .query(String.class).optional();
            if (existant.isPresent()) {
                return existant.get();   // créé en même temps par une autre requête
            }
        }
        throw new IllegalStateException("Aucun code de parrainage libre pour " + base);
    }

    private String codeUnique(String prefixe, int longueur) {
        while (true) {
            var b = new StringBuilder(prefixe);
            for (var i = 0; i < longueur; i++) {
                b.append(ALPHABET.charAt(aleatoire.nextInt(ALPHABET.length())));
            }
            var code = b.toString();
            if (parCode(code).isEmpty()) {
                return code;
            }
        }
    }

    private record CodeBrut(String code, int pourcentage, LocalDate debut, LocalDate fin, Integer max, boolean actif,
                            String origine, UUID beneficiaire, long utilisations) {}

    private Optional<CodeBrut> parCode(String code) {
        return jdbc.sql("""
                SELECT p.*, (SELECT count(*) FROM souscription.code_promo_client u WHERE u.code = p.code AND u.utilise_le IS NOT NULL) AS utilisations
                FROM souscription.code_promo p WHERE p.code = :c
                """).param("c", code).query((rs, n) -> new CodeBrut(rs.getString("code"), rs.getInt("pourcentage"),
                rs.getObject("debut", LocalDate.class), rs.getObject("fin", LocalDate.class), (Integer) rs.getObject("max_utilisations"),
                rs.getBoolean("actif"), rs.getString("origine"), rs.getObject("beneficiaire_id", UUID.class), rs.getLong("utilisations"))).optional();
    }

    private static final String SELECT_BO = """
            SELECT p.*,
                   (SELECT count(*) FROM souscription.code_promo_client u WHERE u.code = p.code) AS ajouts,
                   (SELECT count(*) FROM souscription.code_promo_client u WHERE u.code = p.code AND u.utilise_le IS NOT NULL) AS utilisations
            FROM souscription.code_promo p""";

    private CodePromo lire(String code) {
        return lireOuIntrouvable(code);
    }

    private CodePromo lireOuIntrouvable(String code) {
        return jdbc.sql(SELECT_BO + " WHERE p.code = :c AND p.origine = 'PROMO'").param("c", code).query(ServiceCodesPromo::codePromo).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Code promo introuvable."));
    }

    private static CodePromo codePromo(ResultSet rs, int n) throws SQLException {
        return new CodePromo(rs.getString("code"), rs.getString("libelle"), rs.getInt("pourcentage"), rs.getObject("debut", LocalDate.class),
                rs.getObject("fin", LocalDate.class), (Integer) rs.getObject("max_utilisations"), rs.getBoolean("actif"), rs.getString("origine"),
                rs.getInt("ajouts"), rs.getInt("utilisations"), rs.getInt("version"), rs.getObject("cree_le", OffsetDateTime.class).toInstant());
    }

    private static CodeClient codeClient(ResultSet rs, LocalDate jour) throws SQLException {
        var utilise = rs.getObject("utilise_le", OffsetDateTime.class);
        var debut = rs.getObject("debut", LocalDate.class);
        var fin = rs.getObject("fin", LocalDate.class);
        var max = (Integer) rs.getObject("max_utilisations");
        StatutCode statut;
        if (utilise != null) {
            statut = StatutCode.UTILISE;
        } else if (!rs.getBoolean("actif") || jour.isAfter(fin)) {
            statut = StatutCode.EXPIRE;
        } else if (jour.isBefore(debut)) {
            statut = StatutCode.A_VENIR;
        } else if (max != null && rs.getLong("utilisations") >= max) {
            statut = StatutCode.EPUISE;
        } else {
            statut = StatutCode.DISPONIBLE;
        }
        return new CodeClient(rs.getString("code"), rs.getString("libelle"), rs.getInt("pourcentage"), debut, fin, statut,
                utilise == null ? null : utilise.toInstant());
    }

    private static void verifierDates(LocalDate debut, LocalDate fin) {
        if (fin.isBefore(debut)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "La fin est avant le début.", "fin", "avant le début");
        }
    }

    static String normaliser(String saisie) {
        return saisie == null ? "" : saisie.toUpperCase(Locale.ROOT).replaceAll("\\s", "");
    }

    private static ErreurMetier invalide(String message) {
        return ErreurMetier.surChamp(CodeErreur.CODE_PROMO_INVALIDE, message, "code", message);
    }
}
