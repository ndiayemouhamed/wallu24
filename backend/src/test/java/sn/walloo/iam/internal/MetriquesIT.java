package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import sn.walloo.support.PostgresTestcontainer;

/** Supervision : /actuator/prometheus répond seulement à l'utilisateur « prometheus ». */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "walloo.metriques.mot-de-passe=metriques-test-0123")
@Import(PostgresTestcontainer.class)
class MetriquesIT {

    @Value("${local.server.port}")
    int port;

    private HttpResponse<String> lire(String motDePasse) throws Exception {
        var requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/prometheus")).GET();
        if (motDePasse != null) {
            requete.header("Authorization", "Basic " + Base64.getEncoder()
                    .encodeToString(("prometheus:" + motDePasse).getBytes(StandardCharsets.UTF_8)));
        }
        return HttpClient.newHttpClient().send(requete.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void sansMotDePasseRefuse() throws Exception {
        assertThat(lire(null).statusCode()).isEqualTo(401);
        assertThat(lire("mauvais").statusCode()).isEqualTo(401);
    }

    @Test
    void avecMotDePasseMetriquesPrometheus() throws Exception {
        var reponse = lire("metriques-test-0123");
        assertThat(reponse.statusCode()).isEqualTo(200);
        assertThat(reponse.body()).contains("jvm_memory_used_bytes");
    }

    @Test
    void santeToujoursPublique() throws Exception {
        var reponse = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/actuator/health")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(reponse.statusCode()).isEqualTo(200);
    }
}
