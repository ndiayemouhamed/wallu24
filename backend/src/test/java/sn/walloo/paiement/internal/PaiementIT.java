package sn.walloo.paiement.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.support.Plaques;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Critères de sortie L2-T4 et L2-T6, de bout en bout avec le simulateur : pièces exigées, paiement
 * idempotent, notification signée, contrat actif, notification rejouée sans effet, échec puis
 * nouvel essai, second paiement remboursé (P7).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1",
        "walloo.paiement.secret-simulateur=secret-de-test-des-notifications"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PaiementIT {

    private static final String PIN = "482915";
    private static final byte[] SECRET = "secret-de-test-des-notifications".getBytes(StandardCharsets.UTF_8);
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate demain = LocalDate.now(ZoneId.of("Africa/Dakar")).plusDays(1);
    private String client;
    private String autreClient;

    @BeforeAll
    void preparer() throws Exception {
        client = connecterClient();
        autreClient = connecterClient();
    }

    @Test
    void paiementAccepteActiveLeContratUneSeuleFois() throws Exception {
        var devis = devisAvecPieces();
        var chemin = "/souscriptions/devis/" + devis + "/paiements";

        var lance = payer(chemin, "cle-" + UUID.randomUUID(), "WAVE");
        assertThat(lance.statusCode()).isEqualTo(201);
        var p = lire(lance);
        assertThat(p.get("statut").asString()).isEqualTo("EN_ATTENTE_CONFIRMATION");
        assertThat(p.get("simulateur").asBoolean()).isTrue();
        assertThat(p.get("contratId").isNull()).isTrue();
        var id = p.get("id").asString();

        var cle = "cle-double-" + UUID.randomUUID();
        var premier = lire(payer(chemin, cle, "ORANGE_MONEY"));
        var doubleAppui = payer(chemin, cle, "ORANGE_MONEY");
        assertThat(doubleAppui.statusCode()).isEqualTo(200);
        assertThat(lire(doubleAppui).get("id").asString()).isEqualTo(premier.get("id").asString());

        assertThat(envoyer("POST", "/simulateur/paiements/" + id + "/accepter", client, null).statusCode()).isEqualTo(204);
        var confirme = lire(envoyer("GET", "/paiements/" + id, client, null));
        assertThat(confirme.get("statut").asString()).isEqualTo("CONFIRME");
        assertThat(confirme.get("confirmeLe").isNull()).isFalse();
        var contrat = confirme.get("contratId").asString();
        assertThat(lire(envoyer("GET", "/souscriptions/devis/" + devis, client, null)).get("statut").asString()).isEqualTo("PAYE");
        assertThat(jdbc.sql("SELECT statut || ' ' || numero FROM souscription.contrat WHERE id = :id")
                .param("id", UUID.fromString(contrat)).query(String.class).single()).matches("^ACTIF W24-AUTO-\\d{4}-\\d{6}$");

        // Notification rejouée : rien ne change.
        var corps = jdbc.sql("SELECT corps FROM paiement.notification WHERE paiement_id = :p").param("p", UUID.fromString(id))
                .query(String.class).list().getFirst().getBytes(StandardCharsets.UTF_8);
        assertThat(notifier("WAVE", corps, ServicePaiement.hmac(SECRET, corps)).statusCode()).isEqualTo(204);
        assertThat(jdbc.sql("SELECT count(*) FROM paiement.paiement WHERE devis_id = :d AND statut = 'CONFIRME'")
                .param("d", UUID.fromString(devis)).query(Long.class).single()).isEqualTo(1);

        // Le second paiement, lancé avant la confirmation, est à rembourser (P7).
        assertThat(envoyer("POST", "/simulateur/paiements/" + premier.get("id").asString() + "/accepter", client, null).statusCode()).isEqualTo(204);
        assertThat(lire(envoyer("GET", "/paiements/" + premier.get("id").asString(), client, null)).get("statut").asString()).isEqualTo("REMBOURSE");

        var encore = payer(chemin, "cle-" + UUID.randomUUID(), "WAVE");
        assertThat(encore.statusCode()).isEqualTo(409);
        assertThat(lire(encore).get("code").asString()).isEqualTo("PAIEMENT_DEJA_CONFIRME");
    }

    /** BO-T6 : un moyen retiré dans le back office n'est plus proposé ni accepté. */
    @Test
    void unMoyenRetireNEstPlusProposeNiAccepte() throws Exception {
        var devis = devisAvecPieces();
        jdbc.sql("INSERT INTO common.parametre (cle, valeur, modifie_le) VALUES ('paiement.moyens', 'WAVE,ORANGE_MONEY', now())").update();
        try {
            assertThat(lire(envoyer("GET", "/moyens-paiement", null, null)).toString()).isEqualTo("[\"WAVE\",\"ORANGE_MONEY\"]");
            var refus = payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "CARTE");
            assertThat(refus.statusCode()).isEqualTo(422);
            assertThat(lire(refus).get("code").asString()).isEqualTo("MOYEN_PAIEMENT_NON_AUTORISE");
            assertThat(payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "WAVE").statusCode()).isEqualTo(201);
        } finally {
            jdbc.sql("DELETE FROM common.parametre WHERE cle = 'paiement.moyens'").update();
        }
    }

    @Test
    void paiementRefusePuisNouvelEssaiSurLeMemeContrat() throws Exception {
        var devis = devisAvecPieces();
        var chemin = "/souscriptions/devis/" + devis + "/paiements";
        var premier = lire(payer(chemin, "cle-" + UUID.randomUUID(), "FREE_MONEY")).get("id").asString();
        assertThat(envoyer("POST", "/simulateur/paiements/" + premier + "/refuser", client, null).statusCode()).isEqualTo(204);
        assertThat(lire(envoyer("GET", "/paiements/" + premier, client, null)).get("statut").asString()).isEqualTo("ECHOUE");
        assertThat(lire(envoyer("GET", "/souscriptions/devis/" + devis, client, null)).get("statut").asString()).isEqualTo("VALIDE");

        var second = payer(chemin, "cle-" + UUID.randomUUID(), "CARTE");
        assertThat(second.statusCode()).isEqualTo(201);
        assertThat(jdbc.sql("SELECT count(DISTINCT contrat_id) FROM paiement.paiement WHERE devis_id = :d")
                .param("d", UUID.fromString(devis)).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void piecesExigeesAvantDePayer() throws Exception {
        var devis = devis();
        var r = payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "WAVE");
        assertThat(r.statusCode()).isEqualTo(422);
        assertThat(lire(r).get("code").asString()).isEqualTo("PIECE_MANQUANTE");
        assertThat(lire(r).get("erreurs").size()).isEqualTo(2); // carte grise recto et verso ; identité facultative
        assertThat(envoyer("POST", "/souscriptions/devis/" + devis + "/paiements", client, Map.of("moyen", "WAVE")).statusCode()).isEqualTo(400);
    }

    @Test
    void notificationsSigneesEtControlees() throws Exception {
        var devis = devisAvecPieces();
        var id = lire(payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "WAVE")).get("id").asString();
        var corps = json.writeValueAsBytes(Map.of("reference", "REF-" + UUID.randomUUID(), "paiementId", id, "statut", "CONFIRME", "montant", 1));

        var fausse = notifier("WAVE", corps, "0".repeat(64));
        assertThat(fausse.statusCode()).isEqualTo(401);
        assertThat(lire(fausse).get("code").asString()).isEqualTo("SIGNATURE_INVALIDE");
        assertThat(notifier("WAVE", corps, ServicePaiement.hmac(SECRET, corps)).statusCode()).isEqualTo(400); // mauvais montant
        assertThat(lire(envoyer("GET", "/paiements/" + id, client, null)).get("statut").asString()).isEqualTo("EN_ATTENTE_CONFIRMATION");

        assertThat(envoyer("GET", "/paiements/" + id, autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("POST", "/simulateur/paiements/" + id + "/accepter", autreClient, null).statusCode()).isEqualTo(404);
        assertThat(lire(envoyer("GET", "/moyens-paiement", null, null)).size()).isEqualTo(4);
    }

    @Test
    void contratsConsultablesEtAttestation() throws Exception {
        var devis = devisAvecPieces();
        var id = lire(payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "WAVE")).get("id").asString();
        var enAttente = jdbc.sql("SELECT id FROM souscription.contrat WHERE devis_id = :d").param("d", UUID.fromString(devis))
                .query(UUID.class).single();
        var avant = lire(envoyer("GET", "/contrats/" + enAttente, client, null));
        assertThat(avant.get("statut").asString()).isEqualTo("EN_ATTENTE_PAIEMENT");
        assertThat(avant.get("attestationDisponible").asBoolean()).isFalse();
        assertThat(envoyer("GET", "/contrats/" + enAttente + "/attestation", client, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("GET", "/contrats/" + enAttente + "/note-operation", client, null).statusCode()).isEqualTo(404);

        envoyer("POST", "/simulateur/paiements/" + id + "/accepter", client, null);
        var contrat = lire(envoyer("GET", "/contrats/" + enAttente, client, null));
        assertThat(contrat.get("statut").asString()).isEqualTo("ACTIF");
        assertThat(contrat.get("attestationDisponible").asBoolean()).isTrue();
        assertThat(contrat.get("vehicule").get("immatriculation").asString()).startsWith("DK ");
        assertThat(contrat.get("assure").get("telephone").asString()).startsWith("+2217");
        assertThat(contrat.get("reseau").isNull()).isTrue();
        assertThat(contrat.get("totalPaye").asLong()).isPositive();
        assertThat(contrat.get("paiement").get("moyen").asString()).isEqualTo("WAVE");
        assertThat(contrat.get("paiement").get("payeLe").isNull()).isFalse();
        assertThat(avant.get("paiement").isNull()).isTrue();

        // Un devis payé ne peut pas être retiré de « Mes simulations » ; un devis non payé, si.
        assertThat(envoyer("DELETE", "/souscriptions/devis/" + devis, client, null).statusCode()).isEqualTo(409);
        var autre = devis();
        assertThat(envoyer("DELETE", "/souscriptions/devis/" + autre, autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("DELETE", "/souscriptions/devis/" + autre, client, null).statusCode()).isEqualTo(204);
        var mesDevis = lire(envoyer("GET", "/souscriptions/devis", client, null));
        assertThat(java.util.stream.StreamSupport.stream(mesDevis.spliterator(), false).map(d -> d.get("id").asString()))
                .contains(devis).doesNotContain(autre);

        var actifs = lire(envoyer("GET", "/contrats?statut=ACTIF&taille=100", client, null));
        assertThat(contenu(actifs).map(c -> c.get("id").asString())).contains(enAttente.toString());
        assertThat(contenu(actifs).map(c -> c.get("statut").asString())).containsOnly("ACTIF");
        assertThat(contenu(lire(envoyer("GET", "/contrats", autreClient, null)))
                .map(c -> c.get("id").asString())).doesNotContain(enAttente.toString());

        var pdf = http.send(HttpRequest.newBuilder(uri("/contrats/" + enAttente + "/attestation")).header("Authorization", "Bearer " + client)
                .GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(pdf.statusCode()).isEqualTo(200);
        assertThat(pdf.headers().firstValue("Content-Type")).hasValue("application/pdf");
        assertThat(new String(pdf.body(), 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
        var note = http.send(HttpRequest.newBuilder(uri("/contrats/" + enAttente + "/note-operation")).header("Authorization", "Bearer " + client)
                .GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(note.statusCode()).isEqualTo(200);
        assertThat(new String(note.body(), 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

        assertThat(envoyer("GET", "/contrats/" + enAttente, autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("GET", "/contrats/" + enAttente + "/attestation", autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("GET", "/contrats/" + enAttente + "/note-operation", autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("GET", "/contrats", null, null).statusCode()).isEqualTo(401);
        assertThat(envoyer("GET", "/contrats?taille=101", client, null).statusCode()).isEqualTo(400);

        var plateforme = lire(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1"))).get("accessToken").asString();
        var tous = lire(envoyer("GET", "/contrats?taille=100", plateforme, null));
        assertThat(tous.get("totalElements").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(envoyer("GET", "/contrats/" + enAttente, plateforme, null).statusCode()).isEqualTo(200);

        // Back office : recherche, période, synthèse, montants et export CSV.
        var numero = contrat.get("numero").asString();
        var aujourdhui = LocalDate.now(ZoneId.of("UTC"));
        var trouve = lire(envoyer("GET", "/contrats?q=" + numero + "&du=" + aujourdhui + "&au=" + aujourdhui, plateforme, null));
        assertThat(contenu(trouve).map(c -> c.get("numero").asString())).containsExactly(numero);
        var c0 = trouve.get("contenu").get(0);
        assertThat(c0.get("primeTtc").asLong() + c0.get("fraisOperation").asLong()).isEqualTo(c0.get("totalPaye").asLong());
        assertThat(trouve.get("synthese").get("actifs").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(trouve.get("synthese").get("primesTtc").asLong()).isGreaterThanOrEqualTo(c0.get("primeTtc").asLong());
        var immat = contrat.get("vehicule").get("immatriculation").asString().replace(" ", "-").toLowerCase();
        assertThat(contenu(lire(envoyer("GET", "/contrats?q=" + immat, plateforme, null))).map(c -> c.get("numero").asString())).contains(numero);
        assertThat(lire(envoyer("GET", "/contrats?du=2000-01-01&au=2000-01-31", plateforme, null)).get("totalElements").asLong()).isZero();
        assertThat(envoyer("GET", "/contrats?du=2026-02-01&au=2026-01-01", plateforme, null).statusCode()).isEqualTo(400);
        assertThat(lire(envoyer("GET", "/contrats", client, null)).get("synthese").isNull()).isTrue();

        var export = http.send(HttpRequest.newBuilder(uri("/contrats/export?q=" + numero)).header("Authorization", "Bearer " + plateforme)
                .GET().build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        assertThat(export.statusCode()).isEqualTo(200);
        assertThat(export.headers().firstValue("Content-Type").orElse("")).startsWith("text/csv");
        assertThat(export.body().lines().toList()).hasSize(2);
        assertThat(export.body()).contains("Numéro;Souscrit le").contains(numero + ";").contains(";ACTIF;");
        assertThat(envoyer("GET", "/contrats/export", client, null).statusCode()).isEqualTo(403);
    }

    /** BO-T7 et BO-T8 : suivi d'un contrat payé dans le back office, puis annulation avec remboursement déclaré. */
    @Test
    void suiviPuisAnnulationParLeBackOffice() throws Exception {
        var devis = devisAvecPieces();
        var p = lire(payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "WAVE"));
        envoyer("POST", "/simulateur/paiements/" + p.get("id").asString() + "/accepter", client, null);
        var contratId = lire(envoyer("GET", "/paiements/" + p.get("id").asString(), client, null)).get("contratId").asString();
        var plateforme = lire(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1"))).get("accessToken").asString();
        var contrat = lire(envoyer("GET", "/contrats/" + contratId, plateforme, null));
        var numero = contrat.get("numero").asString();
        var plaque = contrat.get("vehicule").get("immatriculation").asString();

        // Liste filtrée et export.
        var trouve = lire(envoyer("GET", "/contrats?q=" + plaque.toLowerCase().replace(" ", "-") + "&compagnie=AXA&du=" + demain.minusDays(1), plateforme, null));
        assertThat(contenu(trouve).map(c -> c.get("numero").asString())).containsExactly(numero);
        assertThat(lire(envoyer("GET", "/contrats?q=" + numero + "&au=" + demain.minusDays(2), plateforme, null)).get("totalElements").asLong()).isZero();
        var csv = envoyer("GET", "/contrats/export?q=" + numero, plateforme, null);
        assertThat(csv.headers().firstValue("Content-Type").orElse("")).startsWith("text/csv");
        assertThat(csv.body()).contains("Numéro;Souscrit le").contains(numero + ";").contains(";ACTIF;");

        // Pièces et paiements, réservés au back office ; ouverture d'une pièce journalisée.
        assertThat(lire(envoyer("GET", "/contrats/" + contratId + "/pieces", plateforme, null)).size()).isEqualTo(4);
        assertThat(envoyer("GET", "/contrats/" + contratId + "/pieces", client, null).statusCode()).isEqualTo(403);
        var piece = http.send(HttpRequest.newBuilder(uri("/contrats/" + contratId + "/pieces/CARTE_GRISE_RECTO"))
                .header("Authorization", "Bearer " + plateforme).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(piece.statusCode()).isEqualTo(200);
        assertThat(piece.body()).isEqualTo(JPEG);
        assertThat(jdbc.sql("SELECT count(*) FROM common.audit_event WHERE action = 'SOUSCRIPTION.PIECE_CONSULTEE' AND cible_id = :c")
                .param("c", contratId).query(Long.class).single()).isEqualTo(1);
        var paiements = lire(envoyer("GET", "/contrats/" + contratId + "/paiements", plateforme, null));
        assertThat(paiements.get(0).get("statut").asString()).isEqualTo("CONFIRME");
        assertThat(paiements.get(0).get("notifications").size()).isEqualTo(1);
        assertThat(envoyer("GET", "/contrats/" + contratId + "/paiements", client, null).statusCode()).isEqualTo(403);

        // Annulation avec remboursement déclaré (BO-D6).
        var montant = p.get("montant").asLong();
        assertThat(envoyer("POST", "/contrats/" + contratId + "/annulation", client, Map.of("motif", "Erreur")).statusCode()).isEqualTo(403);
        var annulation = Map.of("motif", "Doublon signalé par le client",
                "remboursement", Map.of("reference", "WAVE-RBT-001", "rembourseLe", LocalDate.now(ZoneId.of("Africa/Dakar")).toString(), "montant", montant));
        assertThat(envoyer("POST", "/contrats/" + contratId + "/annulation", plateforme, annulation).statusCode()).isEqualTo(204);
        var annule = lire(envoyer("GET", "/contrats/" + contratId, plateforme, null));
        assertThat(annule.get("statut").asString()).isEqualTo("ANNULE");
        assertThat(annule.get("attestationDisponible").asBoolean()).isFalse();
        assertThat(annule.get("annulation").get("motif").asString()).isEqualTo("Doublon signalé par le client");
        var rembourse = lire(envoyer("GET", "/contrats/" + contratId + "/paiements", plateforme, null)).get(0);
        assertThat(rembourse.get("statut").asString()).isEqualTo("REMBOURSE");
        assertThat(rembourse.get("remboursement").get("reference").asString()).isEqualTo("WAVE-RBT-001");
        assertThat(rembourse.get("remboursement").get("declarePar").asString()).isEqualTo("admin.initial");
        var encore = envoyer("POST", "/contrats/" + contratId + "/annulation", plateforme, Map.of("motif", "Encore"));
        assertThat(encore.statusCode()).isEqualTo(409);
        assertThat(lire(encore).get("code").asString()).isEqualTo("CONTRAT_NON_ANNULABLE");
        assertThat(envoyer("GET", "/contrats/" + contratId + "/attestation", client, null).statusCode()).isEqualTo(404);
    }

    /** BO-T12 : chiffres égaux à la somme des contrats et paiements de la période. */
    @Test
    void tableauDeBordEgalALaSommeDesContratsEtPaiements() throws Exception {
        var devis = devisAvecPieces();
        var p = lire(payer("/souscriptions/devis/" + devis + "/paiements", "cle-" + UUID.randomUUID(), "ORANGE_MONEY"));
        envoyer("POST", "/simulateur/paiements/" + p.get("id").asString() + "/accepter", client, null);
        var plateforme = lire(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1"))).get("accessToken").asString();
        var aujourdhui = LocalDate.now(ZoneId.of("Africa/Dakar"));
        var tableau = lire(envoyer("GET", "/tableau-de-bord?du=" + aujourdhui.minusDays(6) + "&au=" + aujourdhui, plateforme, null));

        var debut = aujourdhui.minusDays(6).atStartOfDay(ZoneId.of("Africa/Dakar")).toOffsetDateTime();
        var fin = aujourdhui.plusDays(1).atStartOfDay(ZoneId.of("Africa/Dakar")).toOffsetDateTime();
        var attendu = jdbc.sql("""
                SELECT count(*), coalesce(sum(d.total_a_payer), 0) FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id
                WHERE c.paye_le >= :du AND c.paye_le < :au AND c.statut <> 'ANNULE'
                """).param("du", debut).param("au", fin).query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).single();
        assertThat(tableau.get("ventes").get("nombre").asLong()).isEqualTo(attendu[0]).isPositive();
        assertThat(tableau.get("ventes").get("montant").asLong()).isEqualTo(attendu[1]);
        long somme = 0;
        for (var c : tableau.get("parCompagnie")) {
            somme += c.get("montant").asLong();
        }
        assertThat(somme).isEqualTo(attendu[1]);
        var confirmesDuJour = jdbc.sql("""
                SELECT count(*) FROM paiement.paiement WHERE statut = 'CONFIRME' AND cree_le >= :du AND cree_le < :au
                """).param("du", aujourdhui.atStartOfDay(ZoneId.of("Africa/Dakar")).toOffsetDateTime()).param("au", fin)
                .query(Long.class).single();
        assertThat(tableau.get("paiementsDuJour").get("confirmes").asLong()).isEqualTo(confirmesDuJour).isPositive();
        assertThat(tableau.get("contratsActifs").asLong()).isPositive();
        assertThat(envoyer("GET", "/tableau-de-bord", client, null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/tableau-de-bord?du=" + aujourdhui + "&au=" + aujourdhui.minusDays(1), plateforme, null).statusCode()).isEqualTo(400);
    }

    // ---------- Outils ----------

    private String devis() throws Exception {
        var v = new HashMap<String, Object>();
        v.put("categorie", 1);
        v.put("energie", "DIESEL");
        v.put("puissanceFiscaleCv", 7);
        v.put("remorque", false);
        v.put("nombrePlaces", 5);
        v.put("valeurNeuve", 8_000_000);
        v.put("valeurDeclaree", 5_000_000);
        v.put("immatriculation", Plaques.aleatoire());
        v.put("annee", 2018);
        var r = envoyer("POST", "/souscriptions/devis", client, Map.of("vehicule", v, "garanties", List.of("RC"),
                "dureeMois", 6, "dateDebut", demain.toString(), "compagnie", "AXA"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return lire(r).get("id").asString();
    }

    private String devisAvecPieces() throws Exception {
        var devis = devis();
        for (var type : List.of("CARTE_GRISE_RECTO", "CARTE_GRISE_VERSO", "PIECE_IDENTITE_RECTO", "PIECE_IDENTITE_VERSO")) {
            var r = http.send(HttpRequest.newBuilder(uri("/souscriptions/devis/" + devis + "/pieces/" + type))
                    .header("Content-Type", "image/jpeg").header("Authorization", "Bearer " + client)
                    .PUT(HttpRequest.BodyPublishers.ofByteArray(JPEG)).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(r.statusCode()).isEqualTo(204);
        }
        return devis;
    }

    private HttpResponse<String> payer(String chemin, String cle, String moyen) throws Exception {
        return http.send(HttpRequest.newBuilder(uri(chemin)).header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + client).header("Idempotency-Key", cle)
                .POST(HttpRequest.BodyPublishers.ofString("{\"moyen\":\"" + moyen + "\"}")).build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> notifier(String prestataire, byte[] corps, String signature) throws Exception {
        return http.send(HttpRequest.newBuilder(uri("/paiements/notifications/" + prestataire)).header("Content-Type", "application/json")
                .header("X-Walloo-Signature", signature).POST(HttpRequest.BodyPublishers.ofByteArray(corps)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private String connecterClient() throws Exception {
        var telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        var id = jdbc.sql("INSERT INTO iam.account (telephone, pin_hash) VALUES (:t, :h) RETURNING id")
                .param("t", telephone).param("h", encodeur.encode(PIN)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'CLIENT')").param("a", id).update();
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN));
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var b = HttpRequest.newBuilder(uri(chemin)).header("Content-Type", "application/json")
                .method(methode, corps == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps)));
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String chemin) {
        return URI.create("http://localhost:" + port + chemin);
    }

    private static java.util.stream.Stream<JsonNode> contenu(JsonNode page) {
        return java.util.stream.StreamSupport.stream(page.get("contenu").spliterator(), false);
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
