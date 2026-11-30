package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Critère de sortie T5, de bout en bout (HTTP réel, PostgreSQL réel) : connexion par PIN ou mot de
 * passe, blocage après 3 échecs (A2), refresh avec rotation et détection de réutilisation,
 * déconnexion, {@code GET /me}, erreurs au format Problem Details.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class AuthentificationIT {

    private static final String PIN = "482915";
    private static final String MOT_DE_PASSE = "Un-mot-de-passe-solide-42";

    @Value("${local.server.port}") int port;
    @Autowired CompteJdbc comptes;
    @Autowired PasswordEncoder encodeur;
    @Autowired JdbcClient jdbc;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();

    // ---------- Connexion ----------

    @Test
    void connexionParTelephoneEtPinPuisMoi() throws Exception {
        var telephone = nouveauTelephone();
        var id = creerCompteMobile(telephone, "CLIENT");

        var reponse = post("/auth/login", loginPin(telephone, PIN));

        assertThat(reponse.statusCode()).isEqualTo(200);
        var jetons = lire(reponse);
        assertThat(jetons.get("typeJeton").asString()).isEqualTo("Bearer");
        assertThat(jetons.get("expireDans").asLong()).isEqualTo(900);
        assertThat(jetons.get("refreshExpireDans").asLong()).isEqualTo(604800);
        assertThat(jetons.get("refreshToken").asString()).hasSizeGreaterThanOrEqualTo(32);

        var moi = get("/me", jetons.get("accessToken").asString());
        assertThat(moi.statusCode()).isEqualTo(200);
        var corps = lire(moi);
        assertThat(corps.get("id").asString()).isEqualTo(id.toString());
        assertThat(corps.get("telephone").asString()).isEqualTo(telephone);
        assertThat(texte(corps.get("profils"))).containsExactly("CLIENT");
        assertThat(texte(corps.get("permissions"))).contains("01a", "17q").doesNotContain("32c", "48gco");
    }

    @Test
    void connexionBackOfficeLoginInsensibleALaCasse() throws Exception {
        var login = "agent." + suffixe();
        comptes.attribuerProfil(comptes.creer(null, null, null, login, encodeur.encode(MOT_DE_PASSE)), "ADMIN_OPERATEUR");

        var reponse = post("/auth/login", loginMotDePasse(login.toUpperCase(), MOT_DE_PASSE));

        assertThat(reponse.statusCode()).isEqualTo(200);
        var moi = lire(get("/me", lire(reponse).get("accessToken").asString()));
        assertThat(moi.get("login").asString()).isEqualTo(login);
        assertThat(moi.has("telephone")).isFalse();
        assertThat(texte(moi.get("permissions"))).contains("41rd", "48gco");
    }

    @Test
    void lAdministrateurInitialEstCreeAuDemarrage() throws Exception {
        var reponse = post("/auth/login", loginMotDePasse("admin.initial", "Mot-de-passe-initial-1"));

        assertThat(reponse.statusCode()).isEqualTo(200);
        assertThat(texte(lire(get("/me", lire(reponse).get("accessToken").asString())).get("profils")))
                .containsExactly("ADMIN_PLATEFORME");
    }

    @Test
    void toutEchecDeConnexionRepondPareil() throws Exception {
        var telephone = nouveauTelephone();
        creerCompteMobile(telephone, "CLIENT");
        var inactif = nouveauTelephone();
        var idInactif = creerCompteMobile(inactif, "CLIENT");
        jdbc.sql("UPDATE iam.account SET statut = 'INACTIF' WHERE id = :id").param("id", idInactif).update();

        var inconnu = post("/auth/login", loginPin(nouveauTelephone(), PIN));
        var mauvaisPin = post("/auth/login", loginPin(telephone, "000000"));
        var compteInactif = post("/auth/login", loginPin(inactif, PIN));

        for (var r : java.util.List.of(inconnu, mauvaisPin, compteInactif)) {
            assertThat(r.statusCode()).isEqualTo(401);
            assertThat(r.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).contains("application/problem+json"));
            assertThat(lire(r).get("code").asString()).isEqualTo("IDENTIFIANTS_INVALIDES");
        }
        assertThat(lire(inconnu).get("detail")).isEqualTo(lire(mauvaisPin).get("detail")).isEqualTo(lire(compteInactif).get("detail"));
    }

    @Test
    void troisEchecsBloquentLeCompteQuinzeMinutes() throws Exception {
        var telephone = nouveauTelephone();
        var id = creerCompteMobile(telephone, "CLIENT");

        for (int i = 0; i < 3; i++) {
            assertThat(post("/auth/login", loginPin(telephone, "111111")).statusCode()).isEqualTo(401);
        }
        var bloqueJusqua = jdbc.sql("SELECT bloque_jusqu_a FROM iam.account WHERE id = :id").param("id", id)
                .query(java.time.OffsetDateTime.class).single().toInstant();
        assertThat(bloqueJusqua).isBetween(Instant.now().plusSeconds(14 * 60), Instant.now().plusSeconds(15 * 60 + 5));

        // Même le bon PIN est refusé pendant le blocage.
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(401);
        assertThat(jdbc.sql("SELECT count(*) FROM common.audit_event WHERE action = 'IAM.COMPTE_BLOQUE' AND acteur_compte_id = :id")
                .param("id", id).query(Long.class).single()).isEqualTo(1);

        // Fin du blocage : la connexion repasse et le compteur repart de zéro.
        jdbc.sql("UPDATE iam.account SET bloque_jusqu_a = now() - interval '1 second' WHERE id = :id").param("id", id).update();
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(200);
        assertThat(jdbc.sql("SELECT echecs_consecutifs FROM iam.account WHERE id = :id").param("id", id)
                .query(Integer.class).single()).isZero();
    }

    @Test
    void uneConnexionReussieRemetLeCompteurAZero() throws Exception {
        var telephone = nouveauTelephone();
        creerCompteMobile(telephone, "CLIENT");

        post("/auth/login", loginPin(telephone, "111111"));
        post("/auth/login", loginPin(telephone, "111111"));
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(200);
        post("/auth/login", loginPin(telephone, "111111"));
        post("/auth/login", loginPin(telephone, "111111"));

        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(200);
    }

    @Test
    void requetesMalFormees() throws Exception {
        var sansType = post("/auth/login", "{\"telephone\":\"+221770000000\",\"pin\":\"123456\"}");
        assertThat(sansType.statusCode()).isEqualTo(400);
        assertThat(lire(sansType).get("code").asString()).isEqualTo("REQUETE_INVALIDE");

        var pinCourt = post("/auth/login", loginPin("+221770000000", "123"));
        assertThat(pinCourt.statusCode()).isEqualTo(400);
        assertThat(lire(pinCourt).get("code").asString()).isEqualTo("VALIDATION_ECHOUEE");
        assertThat(lire(pinCourt).get("erreurs").get(0).get("champ").asString()).isEqualTo("pin");
    }

    // ---------- Jetons ----------

    @Test
    void meSansJetonOuAvecJetonInvalide() throws Exception {
        for (var jeton : new String[] {null, "pas-un-jwt", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.signature-fausse"}) {
            var r = get("/me", jeton);
            assertThat(r.statusCode()).as(String.valueOf(jeton)).isEqualTo(401);
            assertThat(lire(r).get("code").asString()).isEqualTo("NON_AUTHENTIFIE");
            assertThat(r.headers().firstValue("WWW-Authenticate")).hasValue("Bearer");
        }
    }

    @Test
    void refreshAvecRotationEtDetectionDeReutilisation() throws Exception {
        var telephone = nouveauTelephone();
        creerCompteMobile(telephone, "CLIENT");
        var premier = lire(post("/auth/login", loginPin(telephone, PIN))).get("refreshToken").asString();

        var rotation = post("/auth/refresh", refresh(premier));
        assertThat(rotation.statusCode()).isEqualTo(200);
        var second = lire(rotation).get("refreshToken").asString();
        assertThat(second).isNotEqualTo(premier);
        assertThat(get("/me", lire(rotation).get("accessToken").asString()).statusCode()).isEqualTo(200);

        // Réutilisation du premier token : refus, et toute la famille est révoquée (le second aussi).
        var reutilisation = post("/auth/refresh", refresh(premier));
        assertThat(reutilisation.statusCode()).isEqualTo(401);
        assertThat(lire(reutilisation).get("code").asString()).isEqualTo("REFRESH_TOKEN_INVALIDE");
        assertThat(post("/auth/refresh", refresh(second)).statusCode()).isEqualTo(401);
    }

    @Test
    void refreshTokenInconnuOuExpire() throws Exception {
        assertThat(post("/auth/refresh", refresh("x".repeat(43))).statusCode()).isEqualTo(401);

        var telephone = nouveauTelephone();
        creerCompteMobile(telephone, "CLIENT");
        var token = lire(post("/auth/login", loginPin(telephone, PIN))).get("refreshToken").asString();
        jdbc.sql("UPDATE iam.refresh_token SET expire_le = now() - interval '1 second' WHERE empreinte = :e")
                .param("e", ServiceAuthentification.empreinte(token)).update();
        assertThat(post("/auth/refresh", refresh(token)).statusCode()).isEqualTo(401);
    }

    @Test
    void deconnexionIdempotente() throws Exception {
        var telephone = nouveauTelephone();
        creerCompteMobile(telephone, "CLIENT");
        var token = lire(post("/auth/login", loginPin(telephone, PIN))).get("refreshToken").asString();

        assertThat(post("/auth/logout", refresh(token)).statusCode()).isEqualTo(204);
        assertThat(post("/auth/refresh", refresh(token)).statusCode()).isEqualTo(401);
        assertThat(post("/auth/logout", refresh(token)).statusCode()).isEqualTo(204);
        assertThat(post("/auth/logout", refresh("y".repeat(43))).statusCode()).isEqualTo(204);
    }

    @Test
    void lesSecretsNeSontJamaisStockesEnClair() throws Exception {
        var telephone = nouveauTelephone();
        var id = creerCompteMobile(telephone, "CLIENT");
        var token = lire(post("/auth/login", loginPin(telephone, PIN))).get("refreshToken").asString();

        var pinHash = jdbc.sql("SELECT pin_hash FROM iam.account WHERE id = :id").param("id", id).query(String.class).single();
        assertThat(pinHash).startsWith("$argon2id$").doesNotContain(PIN);
        assertThat(jdbc.sql("SELECT count(*) FROM iam.refresh_token WHERE empreinte = :t").param("t", token)
                .query(Long.class).single()).isZero();
    }

    // ---------- Outils ----------

    private UUID creerCompteMobile(String telephone, String profil) {
        var id = comptes.creer(null, telephone, encodeur.encode(PIN), null, null);
        comptes.attribuerProfil(id, profil);
        return id;
    }

    private static String nouveauTelephone() {
        return "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    private static String suffixe() {
        return Long.toString(ThreadLocalRandom.current().nextLong(1L << 40), 36);
    }

    private static String loginPin(String telephone, String pin) {
        return "{\"type\":\"TELEPHONE_PIN\",\"telephone\":\"" + telephone + "\",\"pin\":\"" + pin + "\",\"appareil\":\"Test\"}";
    }

    private static String loginMotDePasse(String login, String motDePasse) {
        return "{\"type\":\"LOGIN_MOT_DE_PASSE\",\"login\":\"" + login + "\",\"motDePasse\":\"" + motDePasse + "\"}";
    }

    private static String refresh(String token) {
        return "{\"refreshToken\":\"" + token + "\"}";
    }

    private HttpResponse<String> post(String chemin, String corps) throws Exception {
        return http.send(HttpRequest.newBuilder(uri(chemin)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(corps)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(String chemin, String jeton) throws Exception {
        var requete = HttpRequest.newBuilder(uri(chemin)).GET();
        if (jeton != null) {
            requete.header("Authorization", "Bearer " + jeton);
        }
        return http.send(requete.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String chemin) {
        return URI.create("http://localhost:" + port + chemin);
    }

    private JsonNode lire(HttpResponse<String> reponse) {
        return json.readTree(reponse.body());
    }

    private static java.util.List<String> texte(JsonNode tableau) {
        var liste = new java.util.ArrayList<String>();
        for (var n : tableau) {
            liste.add(n.asString());
        }
        return liste;
    }
}
