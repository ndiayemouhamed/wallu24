package sn.walloo.contenu.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Feature flags et seuils de mise à jour : réglés au back office, lus sans compte par l'application. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ApplicationIT {

    static final String PAGE_EXPO = "https://expo.dev/accounts/walloo24s-team/projects/walloo24/builds/b-123";

    /** Faux service Expo : un build Android terminé (n° 20), aucun build iOS. */
    static final HttpServer EXPO = demarrerExpo();

    static HttpServer demarrerExpo() {
        try {
            var serveur = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            serveur.createContext("/graphql", echange -> {
                var requete = new String(echange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                var autorise = "Bearer jeton-test".equals(echange.getRequestHeaders().getFirst("Authorization"));
                var builds = requete.contains("ANDROID")
                        ? "[{\"id\":\"b-123\",\"appBuildVersion\":\"20\",\"app\":{\"slug\":\"walloo24\",\"ownerAccount\":{\"name\":\"walloo24s-team\"}}}]"
                        : "[]";
                var corps = ("{\"data\":{\"app\":{\"byId\":{\"builds\":" + builds + "}}}}").getBytes(StandardCharsets.UTF_8);
                echange.getResponseHeaders().add("Content-Type", "application/json");
                echange.sendResponseHeaders(autorise ? 200 : 401, corps.length);
                echange.getResponseBody().write(corps);
                echange.close();
            });
            serveur.start();
            return serveur;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void expo(DynamicPropertyRegistry r) {
        r.add("walloo.expo.api", () -> "http://localhost:" + EXPO.getAddress().getPort() + "/graphql");
        r.add("walloo.expo.jeton", () -> "jeton-test");
    }

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private String plateforme;
    private String vendeur;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        var login = "vendeur." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (login, password_hash) VALUES (:l, :h) RETURNING id")
                .param("l", login).param("h", encodeur.encode("Un-mot-de-passe-solide-42")).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'VENDEUR')").param("a", id).update();
        vendeur = connecter(login, "Un-mot-de-passe-solide-42");
    }

    @Test
    void unFlagSAppliqueSelonPlateformeVersionEtPourcentage() throws Exception {
        var code = "essai_" + UUID.randomUUID().toString().substring(0, 6);
        assertThat(envoyer("POST", "/application/fonctionnalites", vendeur, saisie(code, true, false, null, 100, null)).statusCode()).isEqualTo(403);
        var cree = envoyer("POST", "/application/fonctionnalites", plateforme, saisie(code, true, false, "1.2.0", 100, null));
        assertThat(cree.statusCode()).isEqualTo(201);
        assertThat(envoyer("POST", "/application/fonctionnalites", plateforme, saisie(code, true, false, null, 100, null)).statusCode()).isEqualTo(409);

        var appareil = UUID.randomUUID();
        assertThat(flag(code, "android", "1.2.0", appareil)).isTrue();
        assertThat(flag(code, "android", "1.1.9", appareil)).isFalse();   // version trop ancienne
        assertThat(flag(code, "web", "1.2.0", appareil)).isFalse();       // plateforme non cochée

        // Déploiement progressif : 0 % personne, puis le tirage est stable pour un même appareil.
        var v = lire(cree).get("version").asInt();
        var modif = envoyer("PUT", "/application/fonctionnalites/" + code, plateforme, saisie(code, true, false, null, 0, v));
        assertThat(modif.statusCode()).isEqualTo(200);
        assertThat(flag(code, "android", "1.0.0", appareil)).isFalse();
        // Version périmée : conflit.
        assertThat(envoyer("PUT", "/application/fonctionnalites/" + code, plateforme, saisie(code, true, false, null, 50, v)).statusCode()).isEqualTo(409);
        envoyer("PUT", "/application/fonctionnalites/" + code, plateforme, saisie(code, true, false, null, 50, v + 1));
        var attendu = ControleurApplication.seau(code, appareil) < 50;
        assertThat(flag(code, "android", "1.0.0", appareil)).isEqualTo(attendu);
        assertThat(flag(code, "android", "1.0.0", appareil)).isEqualTo(attendu);

        assertThat(envoyer("DELETE", "/application/fonctionnalites/" + code, plateforme, null).statusCode()).isEqualTo(204);
        assertThat(config("android", "1.0.0", null, appareil).get("fonctionnalites").has(code)).isFalse();
    }

    @Test
    void miseAJourConseilleeOuObligatoireSelonLeBuildInstalle() throws Exception {
        var lien = "https://expo.dev/accounts/walloo24s-team/projects/walloo24/builds";
        var corps = Map.of(
                "android", Map.of("buildMinimum", 10, "buildConseille", 14, "lien", lien),
                "ios", Map.of());
        assertThat(envoyer("PUT", "/application/mises-a-jour", vendeur, corps).statusCode()).isEqualTo(403);
        assertThat(envoyer("PUT", "/application/mises-a-jour", plateforme,
                Map.of("android", Map.of("buildMinimum", 10, "lien", "http://pas-https"), "ios", Map.of())).statusCode()).isEqualTo(400);
        assertThat(envoyer("PUT", "/application/mises-a-jour", plateforme, corps).statusCode()).isEqualTo(200);

        assertThat(config("android", "1.0.0", 9, null).get("miseAJour").get("etat").asString()).isEqualTo("OBLIGATOIRE");
        var conseillee = config("android", "1.0.0", 12, null).get("miseAJour");
        assertThat(conseillee.get("etat").asString()).isEqualTo("CONSEILLEE");
        assertThat(conseillee.get("lien").asString()).isEqualTo(lien);
        assertThat(config("android", "1.0.0", 14, null).get("miseAJour").get("etat").asString()).isEqualTo("A_JOUR");
        assertThat(config("web", "1.0.0", 1, null).get("miseAJour").get("etat").asString()).isEqualTo("A_JOUR");
        assertThat(config("ios", "1.0.0", 1, null).get("miseAJour").get("etat").asString()).isEqualTo("A_JOUR");
        assertThat(envoyer("GET", "/application/configuration?plateforme=windows", null, null).statusCode()).isEqualTo(400);
    }

    @Test
    void sansLienLeBoutonMeneALaDerniereVersionExpo() throws Exception {
        assertThat(envoyer("PUT", "/application/mises-a-jour", plateforme, Map.of("android", Map.of(), "ios", Map.of())).statusCode()).isEqualTo(200);

        // Build 20 publié sur Expo : proposé automatiquement aux builds plus anciens.
        var miseAJour = config("android", "1.0.0", 14, null).get("miseAJour");
        assertThat(miseAJour.get("etat").asString()).isEqualTo("CONSEILLEE");
        assertThat(miseAJour.get("lien").asString()).isEqualTo("/application/telechargement/android");
        assertThat(config("android", "1.0.0", 20, null).get("miseAJour").get("etat").asString()).isEqualTo("A_JOUR");
        assertThat(config("ios", "1.0.0", 1, null).get("miseAJour").get("etat").asString()).isEqualTo("A_JOUR");

        var redirection = envoyer("GET", "/application/telechargement/android", null, null);
        assertThat(redirection.statusCode()).isEqualTo(302);
        assertThat(redirection.headers().firstValue("Location")).contains(PAGE_EXPO);
        assertThat(envoyer("GET", "/application/telechargement/ios", null, null).statusCode()).isEqualTo(404);

        var seuils = lire(envoyer("GET", "/application/mises-a-jour", plateforme, null));
        assertThat(seuils.get("android").get("derniere").get("numero").asInt()).isEqualTo(20);
        assertThat(seuils.get("android").get("derniere").get("page").asString()).isEqualTo(PAGE_EXPO);
    }

    private boolean flag(String code, String plateforme, String version, UUID appareil) throws Exception {
        return config(plateforme, version, null, appareil).get("fonctionnalites").get(code).asBoolean();
    }

    private JsonNode config(String plateforme, String version, Integer build, UUID appareil) throws Exception {
        var url = "/application/configuration?plateforme=" + plateforme + "&version=" + version
                + (build == null ? "" : "&build=" + build) + (appareil == null ? "" : "&appareil=" + appareil);
        var r = envoyer("GET", url, null, null);
        assertThat(r.statusCode()).isEqualTo(200);
        return lire(r);
    }

    private static Map<String, Object> saisie(String code, boolean android, boolean web, String versionMin, int pourcentage, Integer version) {
        var m = new HashMap<String, Object>();
        m.put("code", code);
        m.put("libelle", "Fonctionnalité d'essai");
        m.put("actif", true);
        m.put("android", android);
        m.put("ios", true);
        m.put("web", web);
        m.put("versionMin", versionMin);
        m.put("pourcentage", pourcentage);
        m.put("version", version);
        return m;
    }

    private String connecter(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin));
        if (jeton != null) b.header("Authorization", "Bearer " + jeton);
        if (corps != null) {
            b.header("Content-Type", "application/json").method(methode, HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps)));
        } else {
            b.method(methode, HttpRequest.BodyPublishers.noBody());
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
