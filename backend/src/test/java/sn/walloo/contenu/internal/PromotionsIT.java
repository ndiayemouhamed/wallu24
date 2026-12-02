package sn.walloo.contenu.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** BO-T11. Critère de sortie : une promotion expirée disparaît de l'accueil. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class PromotionsIT {

    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0};

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate aujourdhui = LocalDate.now(ZoneId.of("Africa/Dakar"));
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
    void unePromotionExpireeDisparaitDeLAccueil() throws Exception {
        var enCours = lire(envoyer("POST", "/contenus/promotions", plateforme, saisie("Rentrée -10 %", aujourdhui.minusDays(2), aujourdhui.plusDays(5), true, null)));
        var expiree = lire(envoyer("POST", "/contenus/promotions", plateforme, saisie("Tabaski", aujourdhui.minusDays(10), aujourdhui.minusDays(1), true, null)));
        var future = lire(envoyer("POST", "/contenus/promotions", plateforme, saisie("Noël", aujourdhui.plusDays(3), aujourdhui.plusDays(9), true, null)));
        assertThat(enCours.get("enCours").asBoolean()).isTrue();
        assertThat(expiree.get("enCours").asBoolean()).isFalse();

        var accueil = ids(lire(envoyer("GET", "/promotions", null, null)));
        assertThat(accueil).contains(enCours.get("id").asString()).doesNotContain(expiree.get("id").asString(), future.get("id").asString());

        // Désactivée : retirée aussi ; image publique.
        var chemin = "/contenus/promotions/" + enCours.get("id").asString();
        var image = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin + "/image")).header("Authorization", "Bearer " + plateforme)
                .header("Content-Type", "image/png").PUT(HttpRequest.BodyPublishers.ofByteArray(PNG)).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(image.statusCode()).isEqualTo(204);
        var publique = lire(envoyer("GET", "/promotions", null, null));
        var avecImage = trouver(publique, enCours.get("id").asString());
        assertThat(envoyer("GET", avecImage.get("image").asString(), null, null).statusCode()).isEqualTo(200);
        var version = lire(envoyer("GET", "/contenus/promotions", plateforme, null));
        var v = trouver(version, enCours.get("id").asString()).get("version").asInt();
        assertThat(envoyer("PUT", chemin, plateforme, saisie("Rentrée -10 %", aujourdhui.minusDays(2), aujourdhui.plusDays(5), false, v)).statusCode()).isEqualTo(200);
        assertThat(ids(lire(envoyer("GET", "/promotions", null, null)))).doesNotContain(enCours.get("id").asString());

        assertThat(envoyer("POST", "/contenus/promotions", vendeur, saisie("Promo vendeur", aujourdhui, aujourdhui, true, null)).statusCode()).isEqualTo(403);
        assertThat(envoyer("POST", "/contenus/promotions", plateforme, saisie("Inversée", aujourdhui, aujourdhui.minusDays(1), true, null)).statusCode()).isEqualTo(400);
        for (var p : List.of(enCours, expiree, future)) {
            assertThat(envoyer("DELETE", "/contenus/promotions/" + p.get("id").asString(), plateforme, null).statusCode()).isEqualTo(204);
        }
    }

    @Test
    void coordonneesDuServiceClientRegleesAuBackOfficeEtLuesSansCompte() throws Exception {
        var corps = Map.of("telephone", "+221338001020", "whatsapp", "+221771234567", "horaires", "du lundi au samedi, de 8 h à 20 h");
        assertThat(envoyer("PUT", "/contenus/assistance", vendeur, corps).statusCode()).isEqualTo(403);
        assertThat(envoyer("PUT", "/contenus/assistance", plateforme, Map.of("telephone", "338001020")).statusCode()).isEqualTo(400);

        var enregistre = envoyer("PUT", "/contenus/assistance", plateforme, corps);
        assertThat(enregistre.statusCode()).isEqualTo(200);
        assertThat(lire(enregistre).has("modifieLe")).isTrue();

        var publique = lire(envoyer("GET", "/assistance", null, null));
        assertThat(publique.get("telephone").asString()).isEqualTo("+221338001020");
        assertThat(publique.get("whatsapp").asString()).isEqualTo("+221771234567");
        assertThat(publique.get("horaires").asString()).isEqualTo("du lundi au samedi, de 8 h à 20 h");

        // Champ vidé : plus affiché.
        envoyer("PUT", "/contenus/assistance", plateforme, Map.of("telephone", "", "whatsapp", "+221771234567", "horaires", ""));
        var apres = lire(envoyer("GET", "/assistance", null, null));
        assertThat(apres.has("telephone")).isFalse();
        assertThat(apres.has("horaires")).isFalse();
        assertThat(apres.get("whatsapp").asString()).isEqualTo("+221771234567");
    }

    private static Map<String, Object> saisie(String titre, LocalDate debut, LocalDate fin, boolean actif, Integer version) {
        var m = new HashMap<String, Object>();
        m.put("titre", titre);
        m.put("texte", "Offre de démonstration");
        m.put("compagnie", "AXA");
        m.put("lien", "SIMULATION");
        m.put("debut", debut.toString());
        m.put("fin", fin.toString());
        m.put("ordre", 1);
        m.put("actif", actif);
        m.put("version", version);
        return m;
    }

    private static List<String> ids(JsonNode liste) {
        var l = new ArrayList<String>();
        liste.forEach(n -> l.add(n.get("id").asString()));
        return l;
    }

    private static JsonNode trouver(JsonNode liste, String id) {
        for (var n : liste) {
            if (n.get("id").asString().equals(id)) {
                return n;
            }
        }
        throw new AssertionError(id + " introuvable");
    }

    private String connecter(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var publication = corps == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps));
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", "application/json").method(methode, publication);
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
