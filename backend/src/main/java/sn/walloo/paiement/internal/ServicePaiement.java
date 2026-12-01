package sn.walloo.paiement.internal;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.paiement.internal.MessagesPaiement.Moyen;
import sn.walloo.paiement.internal.MessagesPaiement.Notification;
import sn.walloo.paiement.internal.MessagesPaiement.Paiement;
import sn.walloo.paiement.internal.MessagesPaiement.PaiementDemande;
import sn.walloo.paiement.internal.MessagesPaiement.Statut;
import sn.walloo.souscription.api.Souscriptions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Paiement d'un devis (L2-T4) : lancement idempotent par {@code Idempotency-Key}, notifications
 * signées HMAC-SHA256 et idempotentes par référence du prestataire (P7), activation du contrat à
 * la confirmation (L2-T6). Un second paiement confirmé pour un devis déjà payé passe REMBOURSE (P7).
 */
@Service
class ServicePaiement {

    static final String PROFIL_CLIENT = "CLIENT";
    /** Délai laissé au client pour valider sur son téléphone ou sur la page de paiement (P32). */
    static final Duration ATTENTE_MAX = Duration.ofMinutes(15);

    private final JdbcClient jdbc;
    private final Souscriptions souscriptions;
    private final PrestatairePaiement prestataire;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final JsonMapper json;
    private final sn.walloo.common.api.Parametres parametres;

    ServicePaiement(JdbcClient jdbc, Souscriptions souscriptions, PrestatairePaiement prestataire,
                    UtilisateurCourant utilisateurs, Horloge horloge, JournalAudit journal, JsonMapper json,
                    sn.walloo.common.api.Parametres parametres) {
        this.parametres = parametres;
        this.jdbc = jdbc;
        this.souscriptions = souscriptions;
        this.prestataire = prestataire;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.journal = journal;
        this.json = json;
    }

    record Resultat(Paiement paiement, boolean cree) {}

    /** Moyens autorisés (P3, BO-T6) : tous par défaut. */
    List<Moyen> moyensAutorises() {
        var valeur = parametres.lire(sn.walloo.common.api.Parametres.MOYENS_PAIEMENT);
        if (valeur.isEmpty()) {
            return List.of(Moyen.values());
        }
        var codes = java.util.Arrays.asList(valeur.get().valeur().split(","));
        return java.util.Arrays.stream(Moyen.values()).filter(m -> codes.contains(m.name())).toList();
    }

    @Transactional
    Resultat payer(UUID devisId, String cle, PaiementDemande demande) {
        var client = client();
        var existant = parCle(client, cle);
        if (existant.isPresent()) {
            return new Resultat(existant.get(), false);
        }
        if (!moyensAutorises().contains(demande.moyen())) {
            throw ErreurMetier.surChamp(CodeErreur.MOYEN_PAIEMENT_NON_AUTORISE, "Ce moyen de paiement n'est pas proposé.",
                    "moyen", "moyens possibles : " + moyensAutorises());
        }
        var avant = souscriptions.preparerPaiement(devisId, client);
        var id = UUID.randomUUID();
        var maintenant = horloge.maintenant();
        var lancement = prestataire.lancer(id, demande.moyen(), avant.montant(), demande.telephonePaiement());
        try {
            jdbc.sql("""
                    INSERT INTO paiement.paiement (id, devis_id, contrat_id, client_id, cle_idempotence, moyen, telephone, montant,
                        statut, simulateur, url_paiement, cree_le, expire_le)
                    VALUES (:id, :d, :c, :cl, :k, :m, :t, :montant, 'EN_ATTENTE_CONFIRMATION', :s, :u, :cree, :expire)
                    """).param("id", id).param("d", devisId).param("c", avant.contratId()).param("cl", client).param("k", cle)
                    .param("m", demande.moyen().name()).param("t", demande.telephonePaiement()).param("montant", avant.montant())
                    .param("s", prestataire.simulateur()).param("u", lancement.urlPaiement()).param("cree", utc(maintenant))
                    .param("expire", utc(maintenant.plus(ATTENTE_MAX))).update();
        } catch (DuplicateKeyException memeCle) {
            return new Resultat(parCle(client, cle).orElseThrow(), false); // double appui simultané
        }
        journal.enregistrer(EvenementAudit.succes("PAIEMENT.LANCE").parActeur(client, null).surCible("paiement", id.toString())
                .avecDetails(Map.of("devis", devisId.toString(), "moyen", demande.moyen().name(), "montant", avant.montant())));
        return new Resultat(lire(id).orElseThrow(), true);
    }

    @Transactional(readOnly = true)
    Paiement lireDuClient(UUID id) {
        var client = client();
        return ligne(id).filter(l -> l.clientId().equals(client)).map(this::paiement)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Paiement introuvable."));
    }

    /**
     * Notification d'un prestataire. La signature est vérifiée sur le corps brut avant toute lecture.
     * Idempotente : une référence déjà traitée, ou un paiement déjà conclu, ne change plus rien.
     */
    @Transactional
    void traiterNotification(Moyen moyen, byte[] corps, String signature) {
        if (signature == null || !MessageDigest.isEqual(hmac(prestataire.secretNotifications(moyen), corps)
                .getBytes(StandardCharsets.US_ASCII), signature.strip().toLowerCase(java.util.Locale.ROOT).getBytes(StandardCharsets.US_ASCII))) {
            throw new ErreurMetier(CodeErreur.SIGNATURE_INVALIDE, "Signature de la notification invalide.");
        }
        var n = lireNotification(corps);
        var maintenant = horloge.maintenant();
        jdbc.sql("""
                INSERT INTO paiement.notification (prestataire, reference, paiement_id, corps, traitee, recue_le)
                VALUES (:p, :r, :pid, :c, false, :m)
                """).param("p", moyen.name()).param("r", n.reference()).param("pid", n.paiementId())
                .param("c", new String(corps, StandardCharsets.UTF_8)).param("m", utc(maintenant)).update();

        var dejaTraitee = jdbc.sql("SELECT count(*) FROM paiement.paiement WHERE reference = :r").param("r", n.reference())
                .query(Long.class).single() > 0;
        if (dejaTraitee) {
            return;
        }
        var p = jdbc.sql("SELECT * FROM paiement.paiement WHERE id = :id FOR UPDATE").param("id", n.paiementId())
                .query(ServicePaiement::ligne).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Paiement inconnu."));
        if (!"EN_ATTENTE_CONFIRMATION".equals(p.statut())) {
            return; // déjà conclu par une autre notification
        }
        if (n.montant() != p.montant()) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Le montant ne correspond pas au paiement.",
                    "montant", "attendu " + p.montant());
        }
        if ("ECHOUE".equals(n.statut())) {
            jdbc.sql("UPDATE paiement.paiement SET statut = 'ECHOUE', reference = :r WHERE id = :id")
                    .param("r", n.reference()).param("id", p.id()).update();
            journal.enregistrer(EvenementAudit.echec("PAIEMENT.ECHOUE").surCible("paiement", p.id().toString()));
        } else {
            var activation = souscriptions.activer(p.devisId(), p.moyen());
            var statut = activation.dejaActif() ? "REMBOURSE" : "CONFIRME";
            jdbc.sql("UPDATE paiement.paiement SET statut = :s, reference = :r, confirme_le = :m WHERE id = :id")
                    .param("s", statut).param("r", n.reference()).param("m", utc(maintenant)).param("id", p.id()).update();
            journal.enregistrer(EvenementAudit.succes(activation.dejaActif() ? "PAIEMENT.A_REMBOURSER" : "PAIEMENT.CONFIRME")
                    .surCible("paiement", p.id().toString())
                    .avecDetails(Map.of("contrat", activation.numero(), "montant", p.montant())));
        }
        jdbc.sql("UPDATE paiement.notification SET traitee = true WHERE reference = :r AND NOT traitee").param("r", n.reference()).update();
    }

    /** Démonstration (P29) : le client propriétaire choisit l'issue ; même chemin qu'une vraie notification. */
    @Transactional
    void simuler(UUID id, boolean accepter) {
        if (!prestataire.simulateur()) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Simulateur inactif.");
        }
        var p = lireDuClient(id);
        var corps = json.writeValueAsBytes(Map.of("reference", "SIM-" + UUID.randomUUID(), "paiementId", id.toString(),
                "statut", accepter ? "CONFIRME" : "ECHOUE", "montant", p.montant()));
        traiterNotification(p.moyen(), corps, hmac(prestataire.secretNotifications(p.moyen()), corps));
    }

    // ---------- Outils ----------

    private UUID client() {
        var u = utilisateurs.exiger();
        if (!u.profils().contains(PROFIL_CLIENT)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seul un compte client peut payer.");
        }
        return u.compteId();
    }

    private Optional<Paiement> parCle(UUID client, String cle) {
        return jdbc.sql("SELECT * FROM paiement.paiement WHERE client_id = :c AND cle_idempotence = :k")
                .param("c", client).param("k", cle).query(ServicePaiement::ligne).optional().map(this::paiement);
    }

    private Optional<Paiement> lire(UUID id) {
        return ligne(id).map(this::paiement);
    }

    private Optional<Ligne> ligne(UUID id) {
        return jdbc.sql("SELECT * FROM paiement.paiement WHERE id = :id").param("id", id).query(ServicePaiement::ligne).optional();
    }

    private Notification lireNotification(byte[] corps) {
        JsonNode n;
        try {
            n = json.readTree(corps);
        } catch (RuntimeException illisible) {
            throw new ErreurMetier(CodeErreur.REQUETE_INVALIDE, "Notification illisible.");
        }
        var reference = texte(n, "reference");
        var statut = texte(n, "statut");
        if (reference == null || reference.isBlank() || reference.length() > 100 || texte(n, "paiementId") == null
                || !("CONFIRME".equals(statut) || "ECHOUE".equals(statut)) || n.get("montant") == null || !n.get("montant").isIntegralNumber()) {
            throw new ErreurMetier(CodeErreur.VALIDATION_ECHOUEE, "Notification incomplète.");
        }
        UUID paiement;
        try {
            paiement = UUID.fromString(texte(n, "paiementId"));
        } catch (IllegalArgumentException e) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Notification incomplète.", "paiementId", "UUID attendu");
        }
        return new Notification(reference, paiement, statut, n.get("montant").asLong());
    }

    private static String texte(JsonNode n, String champ) {
        var v = n.get(champ);
        return v == null || v.isNull() ? null : v.asString();
    }

    static String hmac(byte[] secret, byte[] corps) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(corps));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HMAC-SHA256 indisponible", e);
        }
    }

    record Ligne(UUID id, UUID devisId, UUID contratId, UUID clientId, String moyen, String telephone, long montant,
                 String statut, boolean simulateur, String urlPaiement, Instant creeLe, Instant expireLe, Instant confirmeLe) {}

    private static Ligne ligne(ResultSet rs, int n) throws SQLException {
        return new Ligne(rs.getObject("id", UUID.class), rs.getObject("devis_id", UUID.class), rs.getObject("contrat_id", UUID.class),
                rs.getObject("client_id", UUID.class), rs.getString("moyen"), rs.getString("telephone"), rs.getLong("montant"),
                rs.getString("statut"), rs.getBoolean("simulateur"), rs.getString("url_paiement"), instant(rs, "cree_le"),
                instant(rs, "expire_le"), instant(rs, "confirme_le"));
    }

    private Paiement paiement(Ligne l) {
        var statut = Statut.valueOf(l.statut());
        if (statut == Statut.EN_ATTENTE_CONFIRMATION && !l.expireLe().isAfter(horloge.maintenant())) {
            statut = Statut.EXPIRE;
        }
        return new Paiement(l.id(), l.devisId(), statut, Moyen.valueOf(l.moyen()), l.montant(), l.telephone(), l.urlPaiement(),
                statut == Statut.CONFIRME || statut == Statut.REMBOURSE ? l.contratId() : null, l.simulateur(), l.creeLe(), l.confirmeLe());
    }

    private static Instant instant(ResultSet rs, String c) throws SQLException {
        var v = rs.getObject(c, OffsetDateTime.class);
        return v == null ? null : v.toInstant();
    }

    private static OffsetDateTime utc(Instant i) {
        return i == null ? null : i.atOffset(ZoneOffset.UTC);
    }
}
