package sn.walloo.organisation.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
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
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * BO-T9 et BO-T10. Critères de sortie : un client bloqué ne peut plus se connecter, même avec une
 * session ouverte ; un gestionnaire créé se connecte et ne voit que son périmètre.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ComptesBackOfficeIT {

    private static final String PIN = "482915";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String suffixe = Long.toString(ThreadLocalRandom.current().nextLong(1L << 30), 36);
    private String plateforme;
    private UUID operateur;
    private UUID autreOperateur;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = jetons("admin.initial", "Mot-de-passe-initial-1").get("accessToken").asString();
        operateur = UUID.fromString(lire(envoyer("POST", "/operateurs", plateforme, operateur("a"))).get("id").asString());
        autreOperateur = UUID.fromString(lire(envoyer("POST", "/operateurs", plateforme, operateur("b"))).get("id").asString());
    }

    /** Critère de sortie de BO-T10. */
    @Test
    void unGestionnaireCreeSeConnecteEtNeVoitQueSonPerimetre() throws Exception {
        var admin = creer(plateforme, "admin.op." + suffixe, "ADMIN_OPERATEUR", operateur);
        assertThat(admin.statusCode()).isEqualTo(201);
        var motDePasseAdmin = lire(admin).get("motDePasseProvisoire").asString();
        assertThat(motDePasseAdmin).hasSize(16);
        var jetonAdmin = jetons("admin.op." + suffixe, motDePasseAdmin).get("accessToken").asString();

        // L'administrateur d'opérateur crée un gestionnaire, mais pas d'administrateur plateforme ni hors de son opérateur.
        var gestionnaire = creer(jetonAdmin, "gest." + suffixe, "GESTIONNAIRE_OPERATEUR", null);
        assertThat(gestionnaire.statusCode()).isEqualTo(201);
        assertThat(lire(gestionnaire).get("utilisateur").get("operateurId").asString()).isEqualTo(operateur.toString());
        assertThat(creer(jetonAdmin, "pirate." + suffixe, "ADMIN_PLATEFORME", null).statusCode()).isEqualTo(403);
        assertThat(creer(jetonAdmin, "ailleurs." + suffixe, "GESTIONNAIRE_OPERATEUR", autreOperateur).statusCode()).isEqualTo(403);
        assertThat(creer(jetonAdmin, "gest." + suffixe, "GESTIONNAIRE_OPERATEUR", null).statusCode()).isEqualTo(409);

        var idGestionnaire = lire(gestionnaire).get("utilisateur").get("id").asString();
        var session = jetons("gest." + suffixe, lire(gestionnaire).get("motDePasseProvisoire").asString());
        var jetonGest = session.get("accessToken").asString();
        var operateursVus = lire(envoyer("GET", "/operateurs", jetonGest, null)).get("contenu");
        assertThat(operateursVus.size()).isEqualTo(1);
        assertThat(operateursVus.get(0).get("id").asString()).isEqualTo(operateur.toString());
        var utilisateursVus = lire(envoyer("GET", "/utilisateurs?taille=100", jetonGest, null)).get("contenu");
        utilisateursVus.forEach(u -> assertThat(u.get("operateurId").asString()).isEqualTo(operateur.toString()));
        assertThat(lire(envoyer("GET", "/utilisateurs/profils", jetonGest, null)).size()).isEqualTo(1);
        assertThat(creer(jetonGest, "x." + suffixe, "ADMIN_OPERATEUR", null).statusCode()).isEqualTo(403);

        // Pas de modification de son propre compte ; désactivation par l'administrateur : session fermée.
        var moi = Map.of("profil", "GESTIONNAIRE_OPERATEUR", "actif", false);
        assertThat(envoyer("PUT", "/utilisateurs/" + idGestionnaire, jetonGest, moi).statusCode()).isEqualTo(403);
        assertThat(envoyer("PUT", "/utilisateurs/" + idGestionnaire, jetonAdmin, moi).statusCode()).isEqualTo(200);
        assertThat(envoyer("GET", "/me", jetonGest, null).statusCode()).isEqualTo(401);
        assertThat(envoyer("POST", "/auth/refresh", null, Map.of("refreshToken", session.get("refreshToken").asString())).statusCode()).isEqualTo(401);

        // Réactivation et nouveau mot de passe provisoire.
        envoyer("PUT", "/utilisateurs/" + idGestionnaire, jetonAdmin, Map.of("profil", "GESTIONNAIRE_OPERATEUR", "actif", true));
        var nouveau = lire(envoyer("POST", "/utilisateurs/" + idGestionnaire + "/mot-de-passe", jetonAdmin, null)).get("motDePasseProvisoire").asString();
        assertThat(jetons("gest." + suffixe, nouveau).get("accessToken").asString()).isNotBlank();
        assertThat(envoyer("GET", "/utilisateurs/" + idGestionnaire, plateforme, null).statusCode()).isEqualTo(200);
    }

    /** Critère de sortie de BO-T9. */
    @Test
    void unClientBloqueNePeutPlusSeConnecterMemeAvecUneSessionOuverte() throws Exception {
        var telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        var id = jdbc.sql("INSERT INTO iam.account (telephone, pin_hash) VALUES (:t, :h) RETURNING id")
                .param("t", telephone).param("h", encodeur.encode(PIN)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'CLIENT')").param("a", id).update();
        jdbc.sql("INSERT INTO iam.client (account_id, type, civilite, nom, prenom) VALUES (:a, 'PARTICULIER', 'MADAME', 'Ndiaye', 'Fatou')")
                .param("a", id).update();
        var session = lire(envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN)));
        var jeton = session.get("accessToken").asString();
        assertThat(envoyer("GET", "/me", jeton, null).statusCode()).isEqualTo(200);

        var liste = lire(envoyer("GET", "/clients?q=" + telephone.substring(5), plateforme, null));
        assertThat(liste.get("contenu").get(0).get("nom").asString()).isEqualTo("Ndiaye");
        var gestionnaire = jetons(creerDirect("GESTIONNAIRE_OPERATEUR"), "Un-mot-de-passe-solide-42").get("accessToken").asString();
        assertThat(envoyer("GET", "/clients", gestionnaire, null).statusCode()).isEqualTo(403);

        var bloque = lire(envoyer("PUT", "/clients/" + id + "/blocage", plateforme, Map.of("motif", "Fraude au paiement")));
        assertThat(bloque.get("statut").asString()).isEqualTo("INACTIF");
        assertThat(bloque.get("blocage").get("motif").asString()).isEqualTo("Fraude au paiement");
        assertThat(bloque.get("sessionsOuvertes").asInt()).isZero();
        assertThat(envoyer("GET", "/me", jeton, null).statusCode()).isEqualTo(401);
        assertThat(envoyer("POST", "/auth/refresh", null, Map.of("refreshToken", session.get("refreshToken").asString())).statusCode()).isEqualTo(401);
        assertThat(envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN)).statusCode()).isEqualTo(401);

        assertThat(envoyer("DELETE", "/clients/" + id + "/blocage", plateforme, null).statusCode()).isEqualTo(200);
        assertThat(envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN)).statusCode()).isEqualTo(200);
    }

    // ---------- Outils ----------

    private HttpResponse<String> creer(String jeton, String login, String profil, UUID operateurId) throws Exception {
        var corps = new HashMap<String, Object>();
        corps.put("login", login);
        corps.put("nom", "Compte " + login);
        corps.put("profil", profil);
        corps.put("operateurId", operateurId);
        return envoyer("POST", "/utilisateurs", jeton, corps);
    }

    private String creerDirect(String profil) {
        var login = profil.toLowerCase() + "." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (operateur_id, login, password_hash) VALUES (:o, :l, :h) RETURNING id")
                .param("o", operateur).param("l", login).param("h", encodeur.encode("Un-mot-de-passe-solide-42")).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        return login;
    }

    private Map<String, Object> operateur(String lettre) {
        var s = suffixe + lettre;
        var m = new HashMap<String, Object>();
        m.put("nom", "Comptes " + s);
        m.put("adresse", "Rue 1");
        m.put("ville", "Dakar");
        m.put("pays", "SN");
        m.put("telephone", "+221338000000");
        m.put("email", "op" + s + "@exemple.sn");
        m.put("contactNom", "Diop");
        m.put("contactPrenom", "Awa");
        m.put("contactTelephone", "+221770000000");
        m.put("contactEmail", "awa" + s + "@exemple.sn");
        m.put("ninea", "CPT-" + s);
        m.put("registreCommerce", "RC-CPT-" + s);
        return m;
    }

    private JsonNode jetons(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).as("connexion de " + login).isEqualTo(200);
        return lire(r);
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
