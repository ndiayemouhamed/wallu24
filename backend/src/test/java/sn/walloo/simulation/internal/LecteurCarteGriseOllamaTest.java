package sn.walloo.simulation.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.simulation.internal.LecteurCarteGrise.Image;
import tools.jackson.databind.json.JsonMapper;

/** Fournisseur Ollama (modèle local, essais sans clé) : un faux serveur répond comme /api/chat. */
class LecteurCarteGriseOllamaTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final AtomicReference<String> recu = new AtomicReference<>();
    private final AtomicReference<String> reponse = new AtomicReference<>();
    private final AtomicReference<String> autorisation = new AtomicReference<>();
    private HttpServer serveur;

    @BeforeEach
    void demarrer() throws IOException {
        serveur = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        serveur.createContext("/api/chat", e -> {
            recu.set(new String(e.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            autorisation.set(e.getRequestHeaders().getFirst("Authorization"));
            var r = reponse.get();
            var octets = (r == null ? "{\"error\":\"model not found\"}" : r).getBytes(StandardCharsets.UTF_8);
            e.sendResponseHeaders(r == null ? 404 : 200, octets.length);
            e.getResponseBody().write(octets);
            e.close();
        });
        serveur.start();
    }

    @AfterEach
    void arreter() {
        serveur.stop(0);
    }

    private LecteurCarteGrise lecteur() {
        return new LecteurCarteGrise(json, "ollama", "https://inutilise", "http://localhost:" + serveur.getAddress().getPort() + "/", "", "cle-ollama", "");
    }

    @Test
    void sansCleAvecLeSchemaEtLesDeuxImages() {
        var champs = json.writeValueAsString(java.util.Map.of("lisible", true, "immatriculation", "AA-123-BB", "puissance_cv", 9));
        reponse.set(json.writeValueAsString(java.util.Map.of("message", java.util.Map.of("role", "assistant", "content", champs), "done", true)));
        var image = new Image(ServiceLectureCarteGriseTest.JPEG, "image/jpeg");

        var lecteur = lecteur();
        assertThat(lecteur.configure()).isTrue();
        var lu = ServiceLectureCarteGrise.interpreter(lecteur.lire(image, image));

        assertThat(lu.immatriculation()).isEqualTo("AA 123 BB");
        assertThat(lu.puissanceCv()).isEqualTo(9);
        var envoye = json.readTree(recu.get());
        assertThat(envoye.get("model").asString()).isEqualTo("qwen3.5"); // Ollama Cloud (clé)
        assertThat(envoye.get("stream").asBoolean()).isFalse();
        assertThat(envoye.get("think").asBoolean()).isFalse();
        // Ollama Cloud ne prend pas « format » : le schéma est dans la consigne.
        assertThat(envoye.has("format")).isFalse();
        assertThat(envoye.get("messages").get(0).get("content").asString()).contains("puissance_cv");
        assertThat(envoye.get("messages").get(0).get("images").size()).isEqualTo(2);
        assertThat(autorisation.get()).isEqualTo("Bearer cle-ollama"); // Ollama Cloud
    }

    @Test
    void unePhotoTropGrandeEstReduiteAvantLEnvoi() throws Exception {
        var grande = new java.awt.image.BufferedImage(4000, 3000, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var octets = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(grande, "png", octets);

        var reduite = LecteurCarteGrise.reduire(new Image(octets.toByteArray(), "image/png"));

        assertThat(reduite.typeMedia()).isEqualTo("image/jpeg");
        var lue = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(reduite.octets()));
        assertThat(lue.getWidth()).isEqualTo(LecteurCarteGrise.COTE_MAX);
        assertThat(lue.getHeight()).isEqualTo(1200);
        // Une petite photo ou un format non lu reste tel quel.
        var petite = new Image(ServiceLectureCarteGriseTest.JPEG, "image/jpeg");
        assertThat(LecteurCarteGrise.reduire(petite)).isSameAs(petite);
    }

    @Test
    void unObjetEntoureDeTexteEstLu() {
        assertThat(LecteurCarteGrise.objetJson("Voici :\n```json\n{\"lisible\": true}\n```")).isEqualTo("{\"lisible\": true}");
        assertThat(LecteurCarteGrise.objetJson("{\"a\": {\"b\": 1}}")).isEqualTo("{\"a\": {\"b\": 1}}");
    }

    @Test
    void unModeleAbsentRendLaLectureIndisponible() {
        reponse.set(null);
        var image = new Image(ServiceLectureCarteGriseTest.JPEG, "image/jpeg");
        assertThatThrownBy(() -> lecteur().lire(image, image))
                .extracting(e -> ((ErreurMetier) e).code()).isEqualTo(CodeErreur.LECTURE_INDISPONIBLE);
    }
}
