package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import sn.walloo.common.api.EnvoiCode;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Inscription d'un client de bout en bout (HTTP réel, PostgreSQL réel) : code SMS, essais,
 * renvoi, expiration, code secret trop simple, compte créé avec le profil CLIENT et session ouverte.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "walloo.codes.canal=test")
@Import({PostgresTestcontainer.class, InscriptionIT.SmsCaptures.class})
class InscriptionIT {

    /** Remplace l'envoi réel : garde les SMS pour lire le code. */
    @TestConfiguration
    static class SmsCaptures {
        @Bean
        Boite boite() {
            return new Boite();
        }
    }

    record Code(String telephone, String code) {}

    static class Boite implements EnvoiCode {
        final List<Code> recus = new CopyOnWriteArrayList<>();

        @Override
        public Envoi envoyer(String telephone, String email, String code) {
            recus.add(new Code(telephone, code));
            return new Envoi(Canal.SMS, EnvoiCode.masquerTelephone(telephone));
        }

        String dernierCode(String telephone) {
            return recus.reversed().stream().filter(c -> c.telephone().equals(telephone)).findFirst().orElseThrow().code();
        }
    }

    @Value("${local.server.port}") int port;
    @Autowired Boite boite;
    @Autowired JdbcClient jdbc;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private String telephone;

    @BeforeEach
    void numero() {
        telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    @Test
    void inscriptionCompletePuisConnexionAvecLeCodeSecret() throws Exception {
        var debut = post("/inscriptions", identite(telephone));
        assertThat(debut.statusCode()).isEqualTo(201);
        var inscription = lire(debut);
        var id = inscription.get("id").asString();
        assertThat(debut.headers().firstValue("Location")).hasValue("/inscriptions/" + id);
        assertThat(inscription.get("expireDans").asLong()).isBetween(590L, 600L);
        assertThat(inscription.get("renvoiDans").asLong()).isBetween(50L, 60L);
        assertThat(inscription.get("renvoisRestants").asInt()).isEqualTo(3);
        assertThat(inscription.get("canal").asString()).isEqualTo("SMS");
        assertThat(inscription.has("codeDemo")).isFalse();
        assertThat(inscription.get("destination").asString()).startsWith("+221 7").contains("•••");

        var avantVerification = post("/inscriptions/" + id + "/finalisation", "{\"pin\":\"482915\"}");
        assertThat(code(avantVerification)).isEqualTo("INSCRIPTION_NON_VERIFIEE");

        assertThat(post("/inscriptions/" + id + "/verification", codeSms(boite.dernierCode(telephone))).statusCode()).isEqualTo(204);

        var tropSimple = post("/inscriptions/" + id + "/finalisation", "{\"pin\":\"123456\"}");
        assertThat(code(tropSimple)).isEqualTo("VALIDATION_ECHOUEE");
        assertThat(lire(tropSimple).get("erreurs").get(0).get("champ").asString()).isEqualTo("pin");

        var fin = post("/inscriptions/" + id + "/finalisation", "{\"pin\":\"482915\",\"appareil\":\"Test\"}");
        assertThat(fin.statusCode()).isEqualTo(201);
        var moi = lire(get("/me", lire(fin).get("accessToken").asString()));
        assertThat(moi.get("telephone").asString()).isEqualTo(telephone);
        assertThat(moi.get("profils").get(0).asString()).isEqualTo("CLIENT");
        assertThat(moi.get("prenom").asString()).isEqualTo("Karim");
        assertThat(moi.get("nom").asString()).isEqualTo("Sy");
        assertThat(jdbc.sql("SELECT nom || ' ' || prenom FROM iam.client c JOIN iam.account a ON a.id = c.account_id WHERE a.telephone = :t")
                .param("t", telephone).query(String.class).single()).isEqualTo("Sy Karim");

        var connexion = post("/auth/login", "{\"type\":\"TELEPHONE_PIN\",\"telephone\":\"" + telephone + "\",\"pin\":\"482915\"}");
        assertThat(connexion.statusCode()).isEqualTo(200);

        assertThat(code(post("/inscriptions/" + id + "/finalisation", "{\"pin\":\"482915\"}"))).isEqualTo("INSCRIPTION_EXPIREE");
        var deuxiemeFois = post("/inscriptions", identite(telephone));
        assertThat(deuxiemeFois.statusCode()).isEqualTo(409);
        assertThat(lire(deuxiemeFois).get("erreurs").get(0).get("champ").asString()).isEqualTo("telephone");
    }

    @Test
    void cinqCodesFauxTerminentLInscription() throws Exception {
        var id = lire(post("/inscriptions", identite(telephone))).get("id").asString();
        var bon = boite.dernierCode(telephone);
        var faux = bon.equals("000000") ? "111111" : "000000";

        var premier = post("/inscriptions/" + id + "/verification", codeSms(faux));
        assertThat(code(premier)).isEqualTo("CODE_SMS_INVALIDE");
        assertThat(lire(premier).get("detail").asString()).contains("4 essais");
        for (var i = 0; i < 3; i++) {
            post("/inscriptions/" + id + "/verification", codeSms(faux));
        }
        assertThat(code(post("/inscriptions/" + id + "/verification", codeSms(faux)))).isEqualTo("INSCRIPTION_EXPIREE");
        assertThat(code(post("/inscriptions/" + id + "/verification", codeSms(bon)))).isEqualTo("INSCRIPTION_EXPIREE");
    }

    @Test
    void renvoiEspaceDe60SecondesEtCodeExpire() throws Exception {
        var id = lire(post("/inscriptions", identite(telephone))).get("id").asString();
        var premierCode = boite.dernierCode(telephone);

        var tropTot = post("/inscriptions/" + id + "/renvoi", "");
        assertThat(tropTot.statusCode()).isEqualTo(429);
        assertThat(tropTot.headers().firstValue("Retry-After")).isPresent();

        vieillir(id, "dernier_envoi_le", 61);
        var renvoi = post("/inscriptions/" + id + "/renvoi", "");
        assertThat(renvoi.statusCode()).isEqualTo(200);
        assertThat(lire(renvoi).get("renvoisRestants").asInt()).isEqualTo(2);
        var nouveauCode = boite.dernierCode(telephone);
        if (!nouveauCode.equals(premierCode)) {
            assertThat(code(post("/inscriptions/" + id + "/verification", codeSms(premierCode)))).isEqualTo("CODE_SMS_INVALIDE");
        }

        jdbc.sql("UPDATE iam.inscription SET code_expire_le = now() - interval '1 second' WHERE id = :id")
                .param("id", UUID.fromString(id)).update();
        assertThat(code(post("/inscriptions/" + id + "/verification", codeSms(nouveauCode)))).isEqualTo("INSCRIPTION_EXPIREE");
    }

    @Test
    void auPlusTroisInscriptionsParHeurePourUnNumero() throws Exception {
        for (var i = 0; i < 3; i++) {
            assertThat(post("/inscriptions", identite(telephone)).statusCode()).isEqualTo(201);
        }
        var quatrieme = post("/inscriptions", identite(telephone));
        assertThat(quatrieme.statusCode()).isEqualTo(429);
        assertThat(code(quatrieme)).isEqualTo("TROP_DE_REQUETES");
    }

    @Test
    void champsObligatoiresEtInscriptionInconnue() throws Exception {
        var vide = post("/inscriptions", "{\"type\":\"PARTICULIER\",\"civilite\":\"MADAME\",\"nom\":\"\",\"prenom\":\"Awa\",\"telephone\":\"77\"}");
        assertThat(code(vide)).isEqualTo("VALIDATION_ECHOUEE");
        assertThat(lire(vide).get("erreurs").size()).isEqualTo(2);
        assertThat(code(post("/inscriptions/" + UUID.randomUUID() + "/verification", codeSms("123456")))).isEqualTo("INSCRIPTION_EXPIREE");
    }

    @Test
    void codeSecretTropSimple() {
        assertThat(ServiceInscription.tropSimple("111111")).isTrue();
        assertThat(ServiceInscription.tropSimple("123456")).isTrue();
        assertThat(ServiceInscription.tropSimple("987654")).isTrue();
        assertThat(ServiceInscription.tropSimple("482915")).isFalse();
        assertThat(ServiceInscription.tropSimple("112233")).isFalse();
    }

    private void vieillir(String id, String colonne, int secondes) {
        jdbc.sql("UPDATE iam.inscription SET " + colonne + " = " + colonne + " - make_interval(secs => :s) WHERE id = :id")
                .param("s", secondes).param("id", UUID.fromString(id)).update();
    }

    private static String identite(String telephone) {
        return "{\"type\":\"PARTICULIER\",\"civilite\":\"MONSIEUR\",\"nom\":\"Sy\",\"prenom\":\"Karim\",\"telephone\":\""
                + telephone + "\",\"email\":null}";
    }

    private static String codeSms(String code) {
        return "{\"code\":\"" + code + "\"}";
    }

    private String code(HttpResponse<String> reponse) {
        return lire(reponse).get("code").asString();
    }

    private HttpResponse<String> post(String chemin, String corps) throws Exception {
        var requete = HttpRequest.newBuilder(uri(chemin)).header("Content-Type", "application/json");
        requete.POST(corps.isEmpty() ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(corps));
        return http.send(requete.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(String chemin, String jeton) throws Exception {
        return http.send(HttpRequest.newBuilder(uri(chemin)).header("Authorization", "Bearer " + jeton).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String chemin) {
        return URI.create("http://localhost:" + port + chemin);
    }

    private JsonNode lire(HttpResponse<String> reponse) {
        return json.readTree(reponse.body());
    }
}
