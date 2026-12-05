package sn.walloo.simulation.internal;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * POST /simulations/carte-grise/lecture de bout en bout, sans compte : le service de lecture est
 * remplacé par un faux serveur qui répond comme l'API Messages (outil carte_grise). Données fictives.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class LectureCarteGriseIT {

    private static final AtomicReference<String> REPONSE = new AtomicReference<>();
    private static final AtomicReference<String> RECU = new AtomicReference<>();
    private static final AtomicReference<String> CLE_RECUE = new AtomicReference<>();
    private static final HttpServer FAUX_SERVICE = demarrer();

    @Value("${local.server.port}") int port;
    @Autowired JsonMapper json;
    @Autowired LimiteurSimulations limiteur;

    private final HttpClient http = HttpClient.newHttpClient();

    @DynamicPropertySource
    static void lecteur(DynamicPropertyRegistry r) {
        r.add("walloo.lecture-carte-grise.api", () -> "http://localhost:" + FAUX_SERVICE.getAddress().getPort() + "/v1/messages");
        r.add("walloo.lecture-carte-grise.cle-api", () -> "cle-de-test");
        r.add("walloo.lecture-carte-grise.modele", () -> "modele-de-test");
    }

    @AfterAll
    static void arreter() {
        FAUX_SERVICE.stop(0);
    }

    @BeforeEach
    void reinitialiser() {
        limiteur.reinitialiser();
        REPONSE.set(reponseOutil("""
                {"lisible": true, "immatriculation": "AA-123-BB", "titulaire": "M. NDIAYE MODOU",
                 "date_premiere_mise_en_circulation": "01/06/2019", "genre": "Voiture Particulière",
                 "marque": "Hyundai", "modele": "Tucson", "energie": "Essence", "puissance_cv": 9,
                 "cylindree_cm3": 2000, "places": 5, "a_verifier": ["places"]}
                """));
    }

    @Test
    void lesDeuxFacesSontLuesSansCompte() throws Exception {
        var r = lire(ServiceLectureCarteGriseTest.JPEG, ServiceLectureCarteGriseTest.JPEG);

        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        var lue = json.readTree(r.body());
        assertThat(lue.get("immatriculation").asString()).isEqualTo("AA 123 BB");
        assertThat(lue.get("titulaire").asString()).isEqualTo("NDIAYE MODOU");
        assertThat(lue.get("datePremiereMiseEnCirculation").asString()).isEqualTo("2019-06-01");
        assertThat(lue.get("energie").asString()).isEqualTo("ESSENCE");
        assertThat(lue.get("puissanceCv").asInt()).isEqualTo(9);
        assertThat(lue.get("places").asInt()).isEqualTo(5);
        assertThat(lue.get("aVerifier").toString()).isEqualTo("[\"places\"]");

        // La requête au service : clé en en-tête, deux images, outil imposé.
        assertThat(CLE_RECUE.get()).isEqualTo("cle-de-test");
        var envoye = json.readTree(RECU.get());
        assertThat(envoye.get("model").asString()).isEqualTo("modele-de-test");
        assertThat(envoye.get("tool_choice").get("name").asString()).isEqualTo("carte_grise");
        var contenu = envoye.get("messages").get(0).get("content");
        assertThat(contenu.get(0).get("type").asString()).isEqualTo("image");
        assertThat(contenu.get(0).get("source").get("media_type").asString()).isEqualTo("image/jpeg");
        assertThat(contenu.get(1).get("type").asString()).isEqualTo("image");
    }

    @Test
    void uneCarteIllisibleRepond422() throws Exception {
        REPONSE.set(reponseOutil("{\"lisible\": false}"));
        var r = lire(ServiceLectureCarteGriseTest.JPEG, ServiceLectureCarteGriseTest.JPEG);
        assertThat(r.statusCode()).isEqualTo(422);
        assertThat(code(r)).isEqualTo("CARTE_GRISE_ILLISIBLE");
    }

    @Test
    void unServiceEnPanneRepond503() throws Exception {
        REPONSE.set(null);
        var r = lire(ServiceLectureCarteGriseTest.JPEG, ServiceLectureCarteGriseTest.JPEG);
        assertThat(r.statusCode()).isEqualTo(503);
        assertThat(code(r)).isEqualTo("LECTURE_INDISPONIBLE");
    }

    @Test
    void autreChoseQuunePhotoRepond415() throws Exception {
        var r = lire(ServiceLectureCarteGriseTest.JPEG, "%PDF-1.7".getBytes(StandardCharsets.US_ASCII));
        assertThat(r.statusCode()).isEqualTo(415);
        assertThat(code(r)).isEqualTo("TYPE_MEDIA_NON_SUPPORTE");
    }

    @Test
    void cinqLecturesParMinuteEtParAdresse() throws Exception {
        for (int i = 0; i < 5; i++) {
            assertThat(lire(ServiceLectureCarteGriseTest.JPEG, ServiceLectureCarteGriseTest.JPEG).statusCode()).isEqualTo(200);
        }
        var r = lire(ServiceLectureCarteGriseTest.JPEG, ServiceLectureCarteGriseTest.JPEG);
        assertThat(r.statusCode()).isEqualTo(429);
        assertThat(r.headers().firstValue("Retry-After")).isPresent();
    }

    private HttpResponse<String> lire(byte[] recto, byte[] verso) throws Exception {
        var limite = "----walloo" + System.nanoTime();
        var corps = new ByteArrayOutputStream();
        for (var face : new String[] {"recto", "verso"}) {
            corps.write(("--" + limite + "\r\nContent-Disposition: form-data; name=\"" + face + "\"; filename=\"" + face
                    + ".jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            corps.write("recto".equals(face) ? recto : verso);
            corps.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        corps.write(("--" + limite + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/simulations/carte-grise/lecture"))
                .header("Content-Type", "multipart/form-data; boundary=" + limite)
                .POST(HttpRequest.BodyPublishers.ofByteArray(corps.toByteArray())).build();
        return http.send(requete, HttpResponse.BodyHandlers.ofString());
    }

    private String code(HttpResponse<String> r) {
        JsonNode n = json.readTree(r.body());
        return n.get("code").asString();
    }

    /** Réponse de l'API Messages dont le seul bloc est l'outil carte_grise rempli avec ces champs. */
    private static String reponseOutil(String champs) {
        return """
                {"id": "msg_test", "type": "message", "role": "assistant", "stop_reason": "tool_use",
                 "content": [{"type": "tool_use", "id": "toolu_test", "name": "carte_grise", "input": %s}]}
                """.formatted(champs);
    }

    private static HttpServer demarrer() {
        try {
            var serveur = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            serveur.createContext("/v1/messages", echange -> {
                RECU.set(new String(echange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                CLE_RECUE.set(echange.getRequestHeaders().getFirst("x-api-key"));
                var reponse = REPONSE.get();
                var octets = (reponse == null ? "{\"type\":\"error\"}" : reponse).getBytes(StandardCharsets.UTF_8);
                echange.getResponseHeaders().add("Content-Type", "application/json");
                echange.sendResponseHeaders(reponse == null ? 529 : 200, octets.length);
                echange.getResponseBody().write(octets);
                echange.close();
            });
            serveur.start();
            return serveur;
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
