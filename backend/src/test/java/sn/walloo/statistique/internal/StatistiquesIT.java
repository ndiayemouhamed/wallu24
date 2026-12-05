package sn.walloo.statistique.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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

/** Journal des parcours, statistiques et journal des connexions, réservés à la plateforme. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class StatistiquesIT {

    static final String NAVIGATEUR = "Mozilla/5.0 (StatistiquesIT)";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private String plateforme;
    private String vendeur;
    private String vendeurLogin;

    @BeforeAll
    void preparer() throws Exception {
        // Un échec puis une réussite : les deux apparaissent dans le journal des connexions.
        var refus = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial",
                "motDePasse", "Mauvais-mot-de-passe-1", "appareil", "Poste du test"));
        assertThat(refus.statusCode()).isEqualTo(401);
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        vendeurLogin = "vendeur." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (login, password_hash) VALUES (:l, :h) RETURNING id")
                .param("l", vendeurLogin).param("h", encodeur.encode("Un-mot-de-passe-solide-42")).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'VENDEUR')").param("a", id).update();
        vendeur = connecter(vendeurLogin, "Un-mot-de-passe-solide-42");
    }

    @Test
    void lesEvenementsAlimententLEntonnoirEtLesEcrans() throws Exception {
        var appareil = UUID.randomUUID();
        var ecran = "/simulation/test-" + UUID.randomUUID().toString().substring(0, 6);
        var maintenant = Instant.now();
        var anonyme = envoyer("POST", "/evenements", null, lot(appareil, List.of(
                evenement("ecran_vu", ecran, maintenant, Map.of()),
                evenement("simulation_commencee", ecran, maintenant, Map.of("renouvellement", false)),
                evenement("vehicule_renseigne", ecran, maintenant, Map.of("categorie", 1)),
                evenement("simulation_lancee", ecran, maintenant, Map.of("branche", "AUTO")),
                evenement("offre_choisie", ecran, maintenant.plusSeconds(1), Map.of("compagnie", "AXA", "prime", 51250)))));
        assertThat(anonyme.statusCode()).as(anonyme.body()).isEqualTo(202);

        // Connecté : le compte est rattaché ; un horodatage trop ancien prend l'heure de réception.
        var connecte = envoyer("POST", "/evenements", plateforme, lot(appareil, List.of(
                evenement("devis_cree", ecran, maintenant.minus(30, ChronoUnit.DAYS), Map.of()))));
        assertThat(connecte.statusCode()).isEqualTo(202);
        var devis = jdbc.sql("SELECT compte_id IS NOT NULL, survenu_le > now() - interval '1 hour' FROM statistique.evenement "
                + "WHERE appareil_id = :a AND nom = 'devis_cree'").param("a", appareil)
                .query((rs, n) -> new boolean[] {rs.getBoolean(1), rs.getBoolean(2)}).single();
        assertThat(devis[0]).isTrue();
        assertThat(devis[1]).isTrue();

        // Refus : nom libre, propriété non simple, lot vide.
        assertThat(envoyer("POST", "/evenements", null, lot(appareil, List.of(evenement("Ecran Vu", ecran, maintenant, Map.of()))))
                .statusCode()).isEqualTo(400);
        assertThat(envoyer("POST", "/evenements", null, lot(appareil, List.of(evenement("ecran_vu", ecran, maintenant,
                Map.of("objet", Map.of("telephone", "+221770000000"))))))
                .statusCode()).isEqualTo(400);
        assertThat(envoyer("POST", "/evenements", null, lot(appareil, List.of())).statusCode()).isEqualTo(400);

        // Un visiteur qui ne se connecte jamais ; l'appareil ci-dessus s'est connecté : il n'en est pas un.
        var visiteur = UUID.randomUUID();
        assertThat(envoyer("POST", "/evenements", null, lot(visiteur, List.of(evenement("ecran_vu", "/", maintenant, Map.of()))))
                .statusCode()).isEqualTo(202);
        var visiteurs = jdbc.sql("""
                SELECT count(*) FROM (SELECT appareil_id FROM statistique.evenement WHERE appareil_id IN (:a, :v)
                GROUP BY appareil_id HAVING bool_and(compte_id IS NULL)) x""")
                .param("a", appareil).param("v", visiteur).query(Long.class).single();
        assertThat(visiteurs).isEqualTo(1);

        var stats = lire(envoyer("GET", "/statistiques", plateforme, null));
        assertThat(stats.get("utilisateurs").get("appareils").asLong()).isPositive();
        assertThat(stats.get("utilisateurs").get("visiteurs").asLong()).isPositive()
                .isLessThan(stats.get("utilisateurs").get("appareils").asLong());
        assertThat(stats.get("parJour").get(29).get("visiteurs").asLong()).isPositive();
        assertThat(stats.get("parJour").size()).isEqualTo(30);
        var entonnoir = new HashMap<String, Long>();
        stats.get("entonnoir").forEach(e -> entonnoir.put(e.get("etape").asString(), e.get("sessions").asLong()));
        assertThat(entonnoir).containsKeys("simulation_lancee", "paiement_reussi");
        // Les étapes de la saisie du véhicule ouvrent l'entonnoir (abandons avant le premier prix).
        assertThat(stats.get("entonnoir").get(0).get("etape").asString()).isEqualTo("simulation_commencee");
        assertThat(stats.get("entonnoir").get(1).get("etape").asString()).isEqualTo("vehicule_renseigne");
        assertThat(entonnoir.get("simulation_commencee")).isPositive();
        assertThat(entonnoir.get("vehicule_renseigne")).isPositive();
        assertThat(entonnoir.get("simulation_lancee")).isPositive();
        assertThat(entonnoir.get("devis_cree")).isPositive();
        var ecrans = new ArrayList<String>();
        stats.get("ecrans").forEach(e -> ecrans.add(e.get("ecran").asString()));
        assertThat(ecrans).contains(ecran);
        assertThat(stats.get("parPlateforme").get("android").asLong()).isPositive();

        assertThat(envoyer("GET", "/statistiques", vendeur, null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/statistiques", null, null).statusCode()).isEqualTo(401);
        assertThat(envoyer("GET", "/statistiques?du=2026-02-01&au=2026-01-01", plateforme, null).statusCode()).isEqualTo(400);
    }

    @Test
    void leJournalDesConnexionsMontreReussitesEchecsEtHeures() throws Exception {
        var echecs = lire(envoyer("GET", "/statistiques/connexions?resultat=ECHEC&q=admin.initial", plateforme, null));
        var refus = premier(echecs, "IAM.CONNEXION");
        assertThat(refus.get("resultat").asString()).isEqualTo("ECHEC");
        assertThat(refus.get("raison").asString()).isEqualTo("SECRET_INCORRECT");
        assertThat(refus.get("appareil").asString()).isEqualTo("Poste du test");
        assertThat(refus.get("navigateur").asString()).isEqualTo(NAVIGATEUR);
        assertThat(refus.get("compte").get("login").asString()).isEqualTo("admin.initial");
        assertThat(refus.get("compte").get("client").asBoolean()).isFalse();

        var tout = lire(envoyer("GET", "/statistiques/connexions?q=" + vendeurLogin, plateforme, null));
        var reussie = premier(tout, "IAM.CONNEXION");
        assertThat(reussie.get("resultat").asString()).isEqualTo("SUCCES");
        assertThat(reussie.get("canal").asString()).isEqualTo("LOGIN_MOT_DE_PASSE");

        var synthese = tout.get("synthese");
        assertThat(synthese.get("reussies").asLong()).isGreaterThanOrEqualTo(2);
        assertThat(synthese.get("echouees").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(synthese.get("parHeure").size()).isEqualTo(24);
        long parHeure = 0;
        for (var h : synthese.get("parHeure")) {
            parHeure += h.get("reussies").asLong();
        }
        assertThat(parHeure).isEqualTo(synthese.get("reussies").asLong());

        assertThat(envoyer("GET", "/statistiques/connexions", vendeur, null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/statistiques/connexions?resultat=PEUT_ETRE", plateforme, null).statusCode()).isEqualTo(400);
    }

    private static JsonNode premier(JsonNode page, String action) {
        for (var c : page.get("contenu")) {
            if (c.get("action").asString().equals(action)) {
                return c;
            }
        }
        throw new AssertionError(action + " absent : " + page);
    }

    private static Map<String, Object> lot(UUID appareil, List<Map<String, Object>> evenements) {
        return Map.of("appareil", appareil.toString(), "session", UUID.randomUUID().toString(), "plateforme", "android",
                "versionApp", "0.1.0", "evenements", evenements);
    }

    private static Map<String, Object> evenement(String nom, String ecran, Instant le, Map<String, Object> proprietes) {
        return Map.of("nom", nom, "ecran", ecran, "survenuLe", le.toString(), "proprietes", proprietes);
    }

    private String connecter(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var publication = corps == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps));
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", "application/json")
                .header("User-Agent", NAVIGATEUR).method(methode, publication);
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
