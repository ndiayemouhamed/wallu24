package sn.walloo.catalogue.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Critère de sortie T7 : catalogue chargé au démarrage, lecture publique (sans jeton),
 * branche absente si aucun produit actif (C3). Contexte partagé avec AuthentificationIT.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class CatalogueIT {

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired JsonMapper json;
    @Autowired CatalogueJdbc catalogue;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void seuleLaBrancheAutoEstProposee() throws Exception {
        var branches = get("/branches");
        assertThat(branches.size()).isEqualTo(1);
        var auto = branches.get(0);
        assertThat(auto.get("id").asInt()).isEqualTo(1);
        assertThat(auto.get("type").asString()).isEqualTo("AUTO");
        assertThat(auto.get("libelle").asString()).isEqualTo("Auto");                 // C5
    }

    @Test
    void garantiesActivesDeLaBrancheAuto() throws Exception {
        var garanties = get("/branches/1/garanties");
        assertThat(codes(garanties)).containsExactly("RC", "VOL", "INC", "BDG", "ASR", "PJ", "IA");
        assertThat(garanties.get(0).get("obligatoire").asBoolean()).isTrue();
        assertThat(garanties.get(1).get("obligatoire").asBoolean()).isFalse();
        assertThat(garanties.get(5).get("libelle").asString()).isEqualTo("Défense et recours");   // C4
    }

    @Test
    void brancheNonProposeeOuInconnue() throws Exception {
        // HABITAT (3) a un produit AXA actif, mais la branche générique est inactive (C3).
        for (var chemin : List.of("/branches/3/garanties", "/branches/99/garanties")) {
            var r = http.send(HttpRequest.newBuilder(uri(chemin)).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(r.statusCode()).as(chemin).isEqualTo(404);
            assertThat(json.readTree(r.body()).get("code").asString()).isEqualTo("RESSOURCE_INTROUVABLE");
        }
    }

    @Test
    void compagniesActives() throws Exception {
        var compagnies = get("/compagnies");
        assertThat(codes(compagnies)).containsExactly("ALLIANZ", "AXA", "BAOBAB", "NSIA", "TERANGA");     // tri par nom
        assertThat(compagnies.get(3).get("nom").asString()).isEqualTo("NSIA Senegal");
        assertThat(compagnies.get(1).get("telephone").asString()).startsWith("+221");     // « Appeler AXA »
    }

    @Test
    void garantiesAccordeesParCompagnie() {
        // C10 : données de démonstration, chaque compagnie accorde les 6 garanties Auto actives.
        for (var compagnie : List.of("AXA", "NSIA", "ALLIANZ")) {
            for (var garantie : List.of("RC", "VOL", "INC", "BDG", "ASR", "PJ")) {
                assertThat(catalogue.garantieAccordee(compagnie, garantie)).as(compagnie + "/" + garantie).isTrue();
            }
        }
        assertThat(catalogue.garantieAccordee("AXA", "TC")).isFalse();      // garantie inactive, non accordée
        assertThat(catalogue.garantieAccordee("INCONNUE", "RC")).isFalse();
    }

    @Test
    void unRechargementIdentiqueNeFaitRien() {
        var ref = SynchronisationCatalogue.referentielCorrige(new LecteurCatalogue(new ChargeurJsonc()));
        var empreinte = jdbc.sql("SELECT empreinte FROM catalogue.referentiel WHERE nom = 'catalogue'")
                .query(String.class).single();
        assertThat(catalogue.charger(ref, empreinte, Instant.now())).isFalse();
        assertThat(catalogue.charger(ref, "0".repeat(64), Instant.now())).isTrue();
        assertThat(jdbc.sql("SELECT count(*) FROM catalogue.garantie").query(Long.class).single()).isEqualTo(13);
        assertThat(catalogue.charger(ref, empreinte, Instant.now())).isTrue();   // remet l'empreinte réelle
    }

    private JsonNode get(String chemin) throws Exception {
        var r = http.send(HttpRequest.newBuilder(uri(chemin)).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).as(chemin).isEqualTo(200);
        return json.readTree(r.body());
    }

    private URI uri(String chemin) {
        return URI.create("http://localhost:" + port + chemin);
    }

    private static List<String> codes(JsonNode tableau) {
        var liste = new ArrayList<String>();
        tableau.forEach(n -> liste.add(n.get("code").asString()));
        return liste;
    }
}
