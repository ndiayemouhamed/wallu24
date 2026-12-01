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
 * Déclaration de sinistre simplifiée : le client ne saisit que ce que le contrat ne dit pas ; la
 * déclaration reprend le contrat, l'assureur et la plaque, et reçoit ses photos.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1",
        "walloo.paiement.secret-simulateur=secret-de-test-des-notifications"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SinistresIT {

    private static final String PIN = "482915";
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
    private static final byte[] PDF = {'%', 'P', 'D', 'F', '-', '1'};

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate aujourdhui = LocalDate.now(ZoneId.of("Africa/Dakar"));
    private final LocalDate demain = aujourdhui.plusDays(1);
    private String client;
    private String autreClient;
    private String immat;
    private String contrat;
    private String plateforme;
    private String gestionnaire;
    private String vendeur;

    @BeforeAll
    void preparer() throws Exception {
        client = connecterClient();
        autreClient = connecterClient();
        immat = Plaques.aleatoire();
        var devis = devisAvecPieces(client, immat);
        var paiement = lire(payer(client, devis)).get("id").asString();
        assertThat(envoyer("POST", "/simulateur/paiements/" + paiement + "/accepter", client, null).statusCode()).isEqualTo(204);
        contrat = lire(envoyer("GET", "/contrats", client, null)).get("contenu").get(0).get("id").asString();
        // Le contrat commence demain : on le fait commencer il y a dix jours pour déclarer un sinistre passé.
        jdbc.sql("UPDATE souscription.contrat SET date_debut = :d WHERE id = :id")
                .param("d", aujourdhui.minusDays(10)).param("id", UUID.fromString(contrat)).update();
        plateforme = lire(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1")))
                .get("accessToken").asString();
        var suffixe = aleatoire();
        var operateur = envoyer("POST", "/operateurs", plateforme, operateur(suffixe));
        assertThat(operateur.statusCode()).as(operateur.body()).isEqualTo(201);
        var operateurId = UUID.fromString(lire(operateur).get("id").asString());
        gestionnaire = connecterBackOffice(operateurId, "GESTIONNAIRE_OPERATEUR");
        vendeur = connecterBackOffice(operateurId, "VENDEUR");
    }

    @Test
    void declarationReprendLeContratEtRecoitLesPhotos() throws Exception {
        var tiers = Map.of("immatriculation", "DK-1290-AB", "assureur", "AXA", "conducteur", "Moussa Diop", "telephone", "77 123 45 67");
        var corps = declaration(aujourdhui.minusDays(1).toString());
        corps.put("tiers", tiers);
        corps.put("temoins", List.of(Map.of("nom", "Awa Ndiaye", "telephone", "+221 76 000 00 00")));
        corps.put("zones", List.of("AVANT", "DROITE", "AVANT"));
        corps.put("circonstances", " Le taxi a freiné d'un coup. ");
        corps.put("position", Map.of("latitude", 14.69281, "longitude", -17.44672));
        var r = envoyer("POST", "/contrats/" + contrat + "/sinistres", client, corps);

        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        var s = lire(r);
        assertThat(r.headers().firstValue("Location")).hasValue("/sinistres/" + s.get("id").asString());
        assertThat(s.get("numero").asString()).matches("SIN-\\d{4}-\\d{6}");
        assertThat(s.get("statut").asString()).isEqualTo("ENVOYEE");
        assertThat(s.get("contrat").get("id").asString()).isEqualTo(contrat);
        assertThat(s.get("contrat").get("compagnie").get("code").asString()).isEqualTo("AXA");
        assertThat(s.get("contrat").get("immatriculation").asString()).isEqualTo(immat);
        assertThat(s.get("conducteur").isNull()).isTrue();
        assertThat(s.get("tiers").get("immatriculation").asString()).isEqualTo("DK-1290-AB");
        assertThat(s.get("temoins").get(0).get("nom").asString()).isEqualTo("Awa Ndiaye");
        assertThat(s.get("zones")).hasSize(2);
        assertThat(s.get("circonstances").asString()).isEqualTo("Le taxi a freiné d'un coup.");
        assertThat(s.get("photos")).isEmpty();
        assertThat(s.get("position").get("longitude").asDouble()).isEqualTo(-17.44672);
        assertThat(s.get("suivi")).isEmpty();
        assertThat(s.get("assure").get("telephone").asString()).startsWith("+2217");

        var id = s.get("id").asString();
        assertThat(photo(id, client, "image/jpeg", JPEG).statusCode()).isEqualTo(204);
        assertThat(photo(id, client, "image/png", JPEG).statusCode()).isEqualTo(415);
        assertThat(photo(id, autreClient, "image/jpeg", JPEG).statusCode()).isEqualTo(404);
        for (int i = 1; i < 6; i++) {
            assertThat(photo(id, client, "image/jpeg", JPEG).statusCode()).isEqualTo(204);
        }
        assertThat(photo(id, client, "image/jpeg", JPEG).statusCode()).as("6 photos au plus").isEqualTo(400);

        var lu = lire(envoyer("GET", "/sinistres/" + id, client, null));
        assertThat(lu.get("photos")).hasSize(6);
        var photo = lu.get("photos").get(0).get("id").asString();
        var image = http.send(HttpRequest.newBuilder(uri("/sinistres/" + id + "/photos/" + photo)).header("Authorization", "Bearer " + client).build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(image.statusCode()).isEqualTo(200);
        assertThat(image.headers().firstValue("Content-Type")).hasValue("image/jpeg");
        assertThat(image.body()).isEqualTo(JPEG);
        assertThat(envoyer("GET", "/sinistres/" + id + "/photos/" + photo, autreClient, null).statusCode()).isEqualTo(404);
        var liste = lire(envoyer("GET", "/sinistres", client, null));
        assertThat(liste.get("contenu").findValuesAsString("numero")).contains(s.get("numero").asString());
        assertThat(lire(envoyer("GET", "/sinistres", autreClient, null)).get("contenu")).isEmpty();
        assertThat(envoyer("GET", "/sinistres/" + id, autreClient, null).statusCode()).isEqualTo(404);
    }

    @Test
    void controles() throws Exception {
        // Date hors du contrat ou dans le futur.
        var avant = envoyer("POST", "/contrats/" + contrat + "/sinistres", client, declaration(aujourdhui.minusDays(30).toString()));
        assertThat(avant.statusCode()).isEqualTo(400);
        assertThat(lire(avant).get("erreurs").get(0).get("champ").asString()).isEqualTo("date");
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", client, declaration(demain.toString())).statusCode()).isEqualTo(400);

        // Heure mal écrite, type inconnu, conducteur sans téléphone.
        var horsCarte = declaration(aujourdhui.toString());
        horsCarte.put("position", Map.of("latitude", 95, "longitude", 0));
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", client, horsCarte).statusCode()).isEqualTo(400);
        var heure = declaration(aujourdhui.toString());
        heure.put("heure", "25:00");
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", client, heure).statusCode()).isEqualTo(400);
        var conducteur = declaration(aujourdhui.toString());
        conducteur.put("conducteur", Map.of("nom", "Ibou Fall"));
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", client, conducteur).statusCode()).isEqualTo(400);

        // Contrat d'autrui ; sans compte ; un autre conducteur bien renseigné passe.
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", autreClient, declaration(aujourdhui.toString())).statusCode())
                .isEqualTo(404);
        assertThat(envoyer("POST", "/contrats/" + contrat + "/sinistres", null, declaration(aujourdhui.toString())).statusCode())
                .isEqualTo(401);
        conducteur.put("conducteur", Map.of("nom", "Ibou Fall", "telephone", "77 555 44 33", "numeroPermis", "SN-12345"));
        var ok = envoyer("POST", "/contrats/" + contrat + "/sinistres", client, conducteur);
        assertThat(ok.statusCode()).as(ok.body()).isEqualTo(201);
        assertThat(lire(ok).get("conducteur").get("numeroPermis").asString()).isEqualTo("SN-12345");

        // Une photo doit être une image.
        assertThat(photo(lire(ok).get("id").asString(), client, "image/jpeg", PDF).statusCode()).isEqualTo(415);
    }

    @Test
    void suiviEnBackOffice() throws Exception {
        var id = lire(envoyer("POST", "/contrats/" + contrat + "/sinistres", client, declaration(aujourdhui.toString()))).get("id").asString();
        var numero = lire(envoyer("GET", "/sinistres/" + id, client, null)).get("numero").asString();

        // La plateforme voit tout, cherche par numéro, et compte par statut.
        var page = lire(envoyer("GET", "/sinistres?statut=ENVOYEE&q=" + numero, plateforme, null));
        assertThat(page.get("totalElements").asLong()).isEqualTo(1);
        assertThat(page.get("contenu").get(0).get("assure").get("prenom")).isNotNull();
        assertThat(page.get("compteurs").get("envoyees").asLong()).isPositive();
        var parPlaque = lire(envoyer("GET", "/sinistres?q=" + java.net.URLEncoder.encode(immat.replace("-", " ").toLowerCase(), java.nio.charset.StandardCharsets.UTF_8), plateforme, null));
        assertThat(parPlaque.get("contenu").findValuesAsString("numero")).contains(numero);

        // Un client ne suit pas ; un opérateur ne voit pas les sinistres d'un autre ; un vendeur n'a pas le droit.
        assertThat(envoyer("POST", "/sinistres/" + id + "/suivi", client, Map.of("statut", "EN_COURS")).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/sinistres/" + id, gestionnaire, null).statusCode()).isEqualTo(404);
        assertThat(lire(envoyer("GET", "/sinistres?q=" + numero, gestionnaire, null)).get("totalElements").asLong()).isZero();
        assertThat(envoyer("GET", "/sinistres", vendeur, null).statusCode()).isEqualTo(403);

        // En cours avec un message, puis un second message, puis clos.
        var enCours = envoyer("POST", "/sinistres/" + id + "/suivi", plateforme, Map.of("statut", "EN_COURS", "message", " Un expert passe mardi. "));
        assertThat(enCours.statusCode()).as(enCours.body()).isEqualTo(200);
        assertThat(lire(enCours).get("statut").asString()).isEqualTo("EN_COURS");
        assertThat(envoyer("POST", "/sinistres/" + id + "/suivi", plateforme, Map.of("statut", "EN_COURS")).statusCode()).as("rien à enregistrer").isEqualTo(400);
        assertThat(envoyer("POST", "/sinistres/" + id + "/suivi", plateforme, Map.of("statut", "ENVOYEE")).statusCode()).isEqualTo(400);
        assertThat(envoyer("POST", "/sinistres/" + id + "/suivi", plateforme, Map.of("statut", "CLOS", "message", "Réparation acceptée.")).statusCode())
                .isEqualTo(200);
        assertThat(envoyer("POST", "/sinistres/" + id + "/suivi", plateforme, Map.of("statut", "EN_COURS", "message", "x")).statusCode())
                .as("un sinistre clos ne change plus").isEqualTo(400);

        // Le client voit le statut et les messages.
        var vu = lire(envoyer("GET", "/sinistres/" + id, client, null));
        assertThat(vu.get("statut").asString()).isEqualTo("CLOS");
        assertThat(vu.get("suivi")).hasSize(2);
        assertThat(vu.get("suivi").get(0).get("message").asString()).isEqualTo("Un expert passe mardi.");
        assertThat(vu.get("suivi").get(1).get("statut").asString()).isEqualTo("CLOS");
    }

    private static Map<String, Object> declaration(String date) {
        var m = new HashMap<String, Object>();
        m.put("type", "ACCIDENT");
        m.put("date", date);
        m.put("heure", "18:30");
        m.put("lieu", "Rond-point Sahm, Dakar");
        m.put("blesses", false);
        m.put("constat", "AMIABLE");
        return m;
    }

    private static Map<String, Object> operateur(String suffixe) {
        var m = new HashMap<String, Object>();
        m.put("nom", "Sinistres " + suffixe);
        m.put("adresse", "Rue 1");
        m.put("ville", "Dakar");
        m.put("pays", "SN");
        m.put("telephone", "+221338000000");
        m.put("email", "sin" + suffixe.toLowerCase() + "@exemple.sn");
        m.put("contactNom", "Diop");
        m.put("contactPrenom", "Awa");
        m.put("contactTelephone", "+221770000000");
        m.put("contactEmail", "awa" + suffixe.toLowerCase() + "@exemple.sn");
        m.put("ninea", "SIN-" + suffixe);
        m.put("registreCommerce", "RC-SIN-" + suffixe);
        return m;
    }

    private String connecterBackOffice(UUID operateur, String profil) throws Exception {
        var login = profil.toLowerCase() + "." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (operateur_id, login, password_hash) VALUES (:o, :l, :h) RETURNING id")
                .param("o", operateur).param("l", login).param("h", encodeur.encode("Mot-de-passe-sinistres-1")).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", "Mot-de-passe-sinistres-1"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> photo(String sinistre, String jeton, String type, byte[] contenu) throws Exception {
        return http.send(HttpRequest.newBuilder(uri("/sinistres/" + sinistre + "/photos")).header("Content-Type", type)
                .header("Authorization", "Bearer " + jeton).POST(HttpRequest.BodyPublishers.ofByteArray(contenu)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    // ---------- Outils ----------

    private static String aleatoire() {
        return Long.toString(ThreadLocalRandom.current().nextLong(1L << 30), 36).toUpperCase();
    }

    private String devisAvecPieces(String client, String immat) throws Exception {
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

    private HttpResponse<String> payer(String client, String devis) throws Exception {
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
