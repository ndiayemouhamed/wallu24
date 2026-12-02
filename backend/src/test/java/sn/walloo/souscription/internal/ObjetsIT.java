package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.StreamSupport;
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
 * Critère de sortie L2-T19 : un véhicule payé apparaît dans Mes objets sans saisie ; un véhicule
 * ajouté à la main garde ce que le client a écrit (de quoi préremplir la simulation).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1",
        "walloo.paiement.secret-simulateur=secret-de-test-des-notifications"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ObjetsIT {

    private static final String PIN = "482915";
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate demain = LocalDate.now(ZoneId.of("Africa/Dakar")).plusDays(1);
    private String client;
    private String autreClient;
    private String plateforme;

    @BeforeAll
    void preparer() throws Exception {
        client = connecterClient();
        autreClient = connecterClient();
        plateforme = lire(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1")))
                .get("accessToken").asString();
    }

    @Test
    void vehiculePayeApparaitSansSaisie() throws Exception {
        var immat = Plaques.aleatoire("DK");
        var devis = devisAvecPieces(immat);
        var paiement = lire(payer(devis)).get("id").asString();
        assertThat(envoyer("POST", "/simulateur/paiements/" + paiement + "/accepter", client, null).statusCode()).isEqualTo(204);

        var objet = parImmatriculation(lire(envoyer("GET", "/objets", client, null)), immat);
        assertThat(objet).as("véhicule payé dans Mes objets").isNotNull();
        assertThat(objet.get("annee").asInt()).isEqualTo(2018);
        assertThat(objet.get("puissanceFiscaleCv").asInt()).isEqualTo(7);
        assertThat(objet.get("marque").isNull()).isTrue();
        assertThat(objet.get("vehicule").get("energie").asString()).isEqualTo("DIESEL");
        assertThat(objet.get("vehicule").get("valeurDeclaree").asLong()).isEqualTo(5_000_000);
        assertThat(objet.get("carteGrise").asBoolean()).isTrue();
        var assurance = objet.get("assurance");
        assertThat(assurance.get("compagnie").get("code").asString()).isEqualTo("AXA");
        assertThat(assurance.get("garanties").get(0).asString()).isEqualTo("RC");
        assertThat(assurance.get("dateDebut").asString()).isEqualTo(demain.toString());
        assertThat(assurance.get("attestationDisponible").asBoolean()).isTrue();

        // L'immatriculation d'un véhicule sous contrat ne change plus ; le reste, oui.
        var id = objet.get("id").asString();
        var changement = envoyer("PUT", "/objets/" + id, client, demande(Plaques.aleatoire("AB"), "Kia", "Picanto", 2018, 7, null));
        assertThat(changement.statusCode()).isEqualTo(400);
        assertThat(lire(changement).get("erreurs").get(0).get("champ").asString()).isEqualTo("immatriculation");
        var modifie = envoyer("PUT", "/objets/" + id, client, demande(immat, "Kia", "Picanto", 2018, 7, "2027-03-15"));
        assertThat(modifie.statusCode()).as(modifie.body()).isEqualTo(200);
        assertThat(lire(modifie).get("marque").asString()).isEqualTo("Kia");
        assertThat(lire(modifie).get("finVisiteTechnique").asString()).isEqualTo("2027-03-15");
        assertThat(lire(modifie).get("assurance").isNull()).isFalse();

        // Un seul objet par plaque.
        assertThat(StreamSupport.stream(lire(envoyer("GET", "/objets", client, null)).spliterator(), false)
                .filter(o -> o.get("immatriculation").asString().equals(immat)).count()).isEqualTo(1);
    }

    @Test
    void vehiculeAjouteALaMainPuisLuEtModifie() throws Exception {
        var immat = Plaques.aleatoire("TH");
        var cree = envoyer("POST", "/objets", client, demande(immat, " Kia ", "", 2021, 5, "2027-03-15"));

        assertThat(cree.statusCode()).as(cree.body()).isEqualTo(201);
        var o = lire(cree);
        assertThat(cree.headers().firstValue("Location")).hasValue("/objets/" + o.get("id").asString());
        assertThat(o.get("marque").asString()).isEqualTo("Kia");
        assertThat(o.get("modele").isNull()).isTrue();
        assertThat(o.get("annee").asInt()).isEqualTo(2021);
        assertThat(o.get("puissanceFiscaleCv").asInt()).isEqualTo(5);
        assertThat(o.get("assurance").isNull()).isTrue();
        assertThat(o.get("vehicule").isNull()).isTrue();
        assertThat(o.get("carteGrise").asBoolean()).isFalse();

        var lu = envoyer("GET", "/objets/" + o.get("id").asString(), client, null);
        assertThat(lu.statusCode()).isEqualTo(200);
        assertThat(lire(lu).get("immatriculation").asString()).isEqualTo(immat);

        // La même plaque écrite autrement est reconnue.
        var doublon = envoyer("POST", "/objets", client, demande(immat.replace("-", " "), null, null, 2021, 5, null));
        assertThat(doublon.statusCode()).isEqualTo(409);
        assertThat(lire(doublon).get("code").asString()).isEqualTo("VALEUR_DEJA_UTILISEE");

        var autreImmat = Plaques.aleatoire("TH");
        var modifie = envoyer("PUT", "/objets/" + o.get("id").asString(), client, demande(autreImmat, "Kia", "Rio", 2021, 6, null));
        assertThat(modifie.statusCode()).as(modifie.body()).isEqualTo(200);
        assertThat(lire(modifie).get("immatriculation").asString()).isEqualTo(autreImmat);
        assertThat(lire(modifie).get("finVisiteTechnique").isNull()).isTrue();
    }

    @Test
    void controlesEtDroits() throws Exception {
        var o = lire(envoyer("POST", "/objets", client, demande(Plaques.aleatoire("DK"), null, null, 2015, 8, null)));
        var id = o.get("id").asString();

        // Un autre client ne voit ni ne modifie le véhicule ; la plateforme n'a pas de « Mes objets ».
        assertThat(envoyer("GET", "/objets/" + id, autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("PUT", "/objets/" + id, autreClient, demande("DK 001 AA", null, null, 2015, 8, null)).statusCode()).isEqualTo(404);
        assertThat(parImmatriculation(lire(envoyer("GET", "/objets", autreClient, null)), o.get("immatriculation").asString())).isNull();
        assertThat(envoyer("GET", "/objets", plateforme, null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/objets", null, null).statusCode()).isEqualTo(401);

        var anneeFuture = envoyer("POST", "/objets", client, demande(Plaques.aleatoire(), null, null, LocalDate.now().getYear() + 2, 8, null));
        assertThat(anneeFuture.statusCode()).isEqualTo(400);
        var sansCv = new HashMap<String, Object>(demande(Plaques.aleatoire(), null, null, 2015, 8, null));
        sansCv.remove("puissanceFiscaleCv");
        assertThat(envoyer("POST", "/objets", client, sansCv).statusCode()).isEqualTo(400);
        assertThat(envoyer("POST", "/objets", client, demande("dk minuscules", null, null, 2015, 8, null)).statusCode()).isEqualTo(400);
    }

    @Test
    void plaqueAuNouveauOuAncienFormatOuNumeroDeChassis() throws Exception {
        for (var refusee : List.of("DK-123-AB", "DK123AB", "DK 12 AB", "DK 12345 AB", "D 123 AB", "DK 123 A", "ABC")) {
            var r = envoyer("POST", "/objets", client, demande(refusee, null, null, 2015, 8, null));
            assertThat(r.statusCode()).as(refusee).isEqualTo(400);
        }
        var plaque = envoyer("POST", "/objets", client, demande(Plaques.aleatoire("TH"), null, null, 2015, 8, null));
        assertThat(plaque.statusCode()).as(plaque.body()).isEqualTo(201);
        var ancienne = Plaques.ancienne("KL");
        var parAncienne = envoyer("POST", "/objets", client, demande(ancienne, null, null, 2015, 8, null));
        assertThat(parAncienne.statusCode()).as(parAncienne.body()).isEqualTo(201);
        assertThat(lire(parAncienne).get("immatriculation").asString()).isEqualTo(ancienne);
        var chassis = Plaques.chassis();
        var parChassis = envoyer("POST", "/objets", client, demande(chassis, null, null, 2015, 8, null));
        assertThat(parChassis.statusCode()).as(parChassis.body()).isEqualTo(201);
        assertThat(lire(parChassis).get("immatriculation").asString()).isEqualTo(chassis);
        // VIN : 17 caractères, sans I, O ni Q.
        assertThat(envoyer("POST", "/objets", client, demande("VF1RFB00I12345678", null, null, 2015, 8, null)).statusCode()).isEqualTo(400);
    }

    // ---------- Outils ----------

    private static Map<String, Object> demande(String immat, String marque, String modele, int annee, int cv, String finVt) {
        var m = new HashMap<String, Object>();
        m.put("immatriculation", immat);
        m.put("marque", marque);
        m.put("modele", modele);
        m.put("annee", annee);
        m.put("puissanceFiscaleCv", cv);
        m.put("finVisiteTechnique", finVt);
        return m;
    }

    private static JsonNode parImmatriculation(JsonNode liste, String immat) {
        return StreamSupport.stream(liste.spliterator(), false).filter(o -> o.get("immatriculation").asString().equals(immat))
                .findFirst().orElse(null);
    }

    private String devisAvecPieces(String immat) throws Exception {
        var v = new HashMap<String, Object>();
        v.put("categorie", 1);
        v.put("energie", "DIESEL");
        v.put("puissanceFiscaleCv", 7);
        v.put("remorque", false);
        v.put("nombrePlaces", 5);
        v.put("valeurNeuve", 8_000_000);
        v.put("valeurDeclaree", 5_000_000);
        v.put("immatriculation", immat);
        v.put("annee", 2018);
        var r = envoyer("POST", "/souscriptions/devis", client, Map.of("vehicule", v, "garanties", List.of("RC"),
                "dureeMois", 6, "dateDebut", demain.toString(), "compagnie", "AXA"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        var devis = lire(r).get("id").asString();
        for (var type : List.of("CARTE_GRISE_RECTO", "CARTE_GRISE_VERSO", "PIECE_IDENTITE_RECTO", "PIECE_IDENTITE_VERSO")) {
            var p = http.send(HttpRequest.newBuilder(uri("/souscriptions/devis/" + devis + "/pieces/" + type))
                    .header("Content-Type", "image/jpeg").header("Authorization", "Bearer " + client)
                    .PUT(HttpRequest.BodyPublishers.ofByteArray(JPEG)).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(p.statusCode()).isEqualTo(204);
        }
        return devis;
    }

    private HttpResponse<String> payer(String devis) throws Exception {
        var r = http.send(HttpRequest.newBuilder(uri("/souscriptions/devis/" + devis + "/paiements")).header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + client).header("Idempotency-Key", "cle-" + UUID.randomUUID())
                .POST(HttpRequest.BodyPublishers.ofString("{\"moyen\":\"WAVE\"}")).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return r;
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

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
