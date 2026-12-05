package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.organisation.api.FraisOperation;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** BO-T6 : paramètres de souscription et pièces exigées par produit, modifiés dans le back office. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ParametresSouscriptionIT {

    private static final String MOT_DE_PASSE = "Un-mot-de-passe-solide-42";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;
    @Autowired FraisOperation fraisOperation;
    @Autowired ServiceDevis devis;

    private final HttpClient http = HttpClient.newHttpClient();
    private String plateforme;
    private String gestionnaire;
    private String vendeur;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        gestionnaire = connecter(compte("GESTIONNAIRE_OPERATEUR"), MOT_DE_PASSE);
        vendeur = connecter(compte("VENDEUR"), MOT_DE_PASSE);
    }

    @AfterEach
    void retablir() {
        jdbc.sql("DELETE FROM common.parametre WHERE cle LIKE 'souscription.%' OR cle IN ('paiement.moyens', 'organisation.frais-operation-defaut')").update();
    }

    @Test
    void valeursParDefautPuisModifieesParLaPlateforme() throws Exception {
        var defaut = lire(envoyer("GET", "/parametres/souscription", gestionnaire, null));
        assertThat(defaut.get("fraisOperationDefaut").decimalValue()).isEqualByComparingTo("5.00");
        assertThat(defaut.get("validiteDevisMinutes").asInt()).isEqualTo(30);
        assertThat(defaut.get("conservationDevisJours").asInt()).isEqualTo(15);
        assertThat(defaut.get("moyensPaiement").size()).isEqualTo(4);
        assertThat(envoyer("GET", "/parametres/souscription", vendeur, null).statusCode()).isEqualTo(403);

        var saisie = Map.of("fraisOperationDefaut", 4.5, "validiteDevisMinutes", 45, "conservationDevisJours", 10,
                "moyensPaiement", List.of("ORANGE_MONEY", "WAVE"));
        assertThat(envoyer("PUT", "/parametres/souscription", gestionnaire, saisie).statusCode()).isEqualTo(403);
        var modifie = lire(envoyer("PUT", "/parametres/souscription", plateforme, saisie));
        assertThat(modifie.get("moyensPaiement").toString()).isEqualTo("[\"WAVE\",\"ORANGE_MONEY\"]");
        assertThat(modifie.get("modifiePar").asString()).isEqualTo("admin.initial");
        assertThat(fraisOperation.tauxPour(null)).isEqualByComparingTo("4.50");
        assertThat(devis.validite().toMinutes()).isEqualTo(45);
        assertThat(devis.conservation().toDays()).isEqualTo(10);
        assertThat(lire(envoyer("GET", "/moyens-paiement", null, null)).size()).isEqualTo(2);

        var inconnu = Map.of("fraisOperationDefaut", 5, "validiteDevisMinutes", 30, "conservationDevisJours", 15,
                "moyensPaiement", List.of("CHEQUE"));
        assertThat(envoyer("PUT", "/parametres/souscription", plateforme, inconnu).statusCode()).isEqualTo(400);
        assertThat(envoyer("PUT", "/parametres/souscription", plateforme, Map.of("fraisOperationDefaut", 5, "validiteDevisMinutes", 2,
                "conservationDevisJours", 15, "moyensPaiement", List.of("WAVE"))).statusCode()).isEqualTo(400);
    }

    @Test
    void piecesExigeesParProduit() throws Exception {
        var chemin = "/catalogue/produits/NSIA-AUTO/pieces-requises";
        assertThat(lire(envoyer("GET", chemin, gestionnaire, null)).get("pieces").size()).isEqualTo(2); // carte grise par défaut
        var r = envoyer("PUT", chemin, gestionnaire, Map.of("pieces", List.of("PIECE_IDENTITE_RECTO", "CARTE_GRISE_RECTO")));
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(lire(r).get("pieces").toString()).isEqualTo("[\"CARTE_GRISE_RECTO\",\"PIECE_IDENTITE_RECTO\"]");
        assertThat(devis.piecesRequises("NSIA")).extracting(Enum::name).containsExactly("CARTE_GRISE_RECTO", "PIECE_IDENTITE_RECTO");
        assertThat(devis.piecesRequises("AXA")).extracting(Enum::name).containsExactly("CARTE_GRISE_RECTO", "CARTE_GRISE_VERSO");
        assertThat(envoyer("PUT", chemin, vendeur, Map.of("pieces", List.of())).statusCode()).isEqualTo(403);
        assertThat(lire(envoyer("PUT", chemin, plateforme, Map.of("pieces", List.of()))).get("pieces").size()).isZero();
    }

    private String compte(String profil) {
        var login = profil.toLowerCase() + "." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (login, password_hash) VALUES (:l, :h) RETURNING id")
                .param("l", login).param("h", encodeur.encode(MOT_DE_PASSE)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        return login;
    }

    private String connecter(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).as("connexion de " + login).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var publication = corps == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps));
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", "application/json")
                .method(methode, publication);
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
