package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.json.JsonMapper;

/** Mode démonstration (I6) : le code est rendu dans la réponse et permet de vérifier le numéro. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "walloo.codes.canal=demo")
@Import(PostgresTestcontainer.class)
class InscriptionDemoIT {

    @Value("${local.server.port}") int port;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void leCodeEstRenduEtVerifiable() throws Exception {
        var telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        var debut = post("/inscriptions", "{\"type\":\"PARTICULIER\",\"civilite\":\"MADAME\",\"nom\":\"Diop\",\"prenom\":\"Awa\",\"telephone\":\""
                + telephone + "\"}");
        assertThat(debut.statusCode()).isEqualTo(201);
        var corps = json.readTree(debut.body());
        assertThat(corps.get("canal").asString()).isEqualTo("DEMO");
        var code = corps.get("codeDemo").asString();
        assertThat(code).matches("^[0-9]{6}$");

        var verification = post("/inscriptions/" + corps.get("id").asString() + "/verification", "{\"code\":\"" + code + "\"}");
        assertThat(verification.statusCode()).isEqualTo(204);
    }

    private HttpResponse<String> post(String chemin, String corps) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(corps)).build(),
                HttpResponse.BodyHandlers.ofString());
    }
}
