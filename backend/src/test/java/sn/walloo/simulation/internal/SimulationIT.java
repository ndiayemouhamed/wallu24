package sn.walloo.simulation.internal;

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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Critère de sortie T10 : POST /simulations/auto de bout en bout, sans compte (S1), avec le
 * détail par compagnie et les erreurs du contrat. Données : celles de docs/ (AXA accorde RC et
 * Vol ; NSIA accorde Vol et Bris de glace ; Allianz n'accorde rien).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class SimulationIT {

    @Value("${local.server.port}") int port;
    @Autowired JsonMapper json;
    @Autowired BaremesRc baremes;
    @Autowired LimiteurSimulations limiteur;

    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void reinitialiserLimiteur() {
        limiteur.reinitialiser();
    }

    @Test
    void uneOffreParCompagnieAvecLeDetail() throws Exception {
        var r = simuler(requete());

        assertThat(r.statusCode()).isEqualTo(200);
        var resultat = lire(r);
        assertThat(resultat.get("devise").asString()).isEqualTo("XOF");
        assertThat(resultat.get("dureeMois").asInt()).isEqualTo(12);
        assertThat(resultat.get("dateDebut").asString()).isEqualTo(aujourdhui().toString());
        var offres = resultat.get("offres");
        assertThat(codesCompagnies(offres)).containsExactly("ALLIANZ", "AXA", "NSIA");

        var rcAxa = baremes.primeAnnuelle("AXA", "CAT1", Energie.ESSENCE, 8, false).getAsInt();
        var axa = offres.get(1);
        assertLigne(axa.get("lignes").get(0), "RC", "ACCORDEE", (long) rcAxa);
        assertLigne(axa.get("lignes").get(1), "VOL", "ACCORDEE", 12_600L);
        assertLigne(axa.get("lignes").get(2), "BDG", "NON_ACCORDEE", null);
        assertThat(axa.get("lignes").get(0).get("garantie").get("libelle").asString()).isEqualTo("Responsabilité civile");
        assertThat(axa.get("totalPrimeGaranties").asLong()).isEqualTo(rcAxa + 12_600L);
        assertThat(axa.get("frais").size()).isZero();
        assertThat(axa.get("totalFrais").asLong()).isZero();
        assertThat(axa.get("totalPrime").asLong()).isEqualTo(rcAxa + 12_600L);
        assertThat(axa.get("complete").asBoolean()).isFalse();

        var nsia = offres.get(2);
        assertLigne(nsia.get("lignes").get(0), "RC", "NON_ACCORDEE", null);
        assertLigne(nsia.get("lignes").get(1), "VOL", "ACCORDEE", 12_600L);
        assertLigne(nsia.get("lignes").get(2), "BDG", "ACCORDEE", 15_000L);

        var allianz = offres.get(0);
        assertThat(allianz.get("totalPrime").asLong()).isZero();
        for (var l : allianz.get("lignes")) {
            assertThat(l.get("statut").asString()).isEqualTo("NON_ACCORDEE");
        }
    }

    @Test
    void filtreCompagniesEtProrata() throws Exception {
        var corps = requete();
        corps.put("compagnies", List.of("AXA"));
        corps.put("dureeMois", 6);

        var offres = lire(simuler(corps)).get("offres");

        assertThat(codesCompagnies(offres)).containsExactly("AXA");
        assertLigne(offres.get(0).get("lignes").get(1), "VOL", "ACCORDEE", 6_300L);
    }

    @Test
    void auDelaDeCinquanteChevauxLeTarifCinquanteSApplique() throws Exception {
        var corps = requete();
        corps.put("compagnies", List.of("AXA"));
        vehicule(corps).put("puissanceFiscaleCv", 75);

        var rc = lire(simuler(corps)).get("offres").get(0).get("lignes").get(0).get("montant").asLong();

        assertThat(rc).isEqualTo(baremes.primeAnnuelle("AXA", "CAT1", Energie.ESSENCE, 50, false).getAsInt());
    }

    @Test
    void reglesMetierRefuseesEn422() throws Exception {
        var sansRc = requete();
        sansRc.put("garanties", List.of("VOL"));
        assertErreur(simuler(sansRc), 422, "GARANTIE_RC_OBLIGATOIRE", "garanties");

        var inconnue = requete();
        inconnue.put("garanties", List.of("RC", "TC"));   // Tierce complète : inactive au catalogue
        assertErreur(simuler(inconnue), 422, "GARANTIE_INCONNUE", "garanties");

        var categorie = requete();
        vehicule(categorie).put("categorie", 2);
        assertErreur(simuler(categorie), 422, "CATEGORIE_NON_SUPPORTEE", "vehicule.categorie");

        var hier = requete();
        hier.put("dateDebut", aujourdhui().minusDays(1).toString());
        assertErreur(simuler(hier), 422, "DATE_DEBUT_INVALIDE", "dateDebut");

        var compagnie = requete();
        compagnie.put("compagnies", List.of("AXA", "XYZ"));
        assertErreur(simuler(compagnie), 422, "COMPAGNIE_INCONNUE", "compagnies");
    }

    @Test
    void validationEn400() throws Exception {
        var duree = requete();
        duree.put("dureeMois", 13);
        assertErreur(simuler(duree), 400, "VALIDATION_ECHOUEE", "dureeMois");

        var puissance = requete();
        vehicule(puissance).put("puissanceFiscaleCv", 0);
        assertErreur(simuler(puissance), 400, "VALIDATION_ECHOUEE", "vehicule.puissanceFiscaleCv");

        var doublon = requete();
        doublon.put("garanties", List.of("RC", "RC"));
        assertErreur(simuler(doublon), 400, "VALIDATION_ECHOUEE", "garanties");

        var energie = requete();
        vehicule(energie).put("energie", "GPL");
        var r = simuler(energie);
        assertThat(r.statusCode()).isEqualTo(400);
        assertThat(lire(r).get("code").asString()).isEqualTo("REQUETE_INVALIDE");
    }

    @Test
    void champsFacultatifsS6AcceptesSansEffet() throws Exception {
        var avec = requete();
        avec.put("compagnies", List.of("AXA"));
        vehicule(avec).putAll(Map.of("marque", "Toyota", "genre", "VP", "cylindreeCm3", 1600,
                "datePremiereMiseEnCirculation", "2020-01-15"));
        var sans = requete();
        sans.put("compagnies", List.of("AXA"));

        assertThat(lire(simuler(avec)).get("offres")).isEqualTo(lire(simuler(sans)).get("offres"));
    }

    @Test
    void dixSimulationsParMinuteEtParAdresse() throws Exception {
        var corps = requete();
        corps.put("compagnies", List.of("AXA"));
        for (int i = 0; i < 10; i++) {
            assertThat(simuler(corps).statusCode()).as("requête " + (i + 1)).isEqualTo(200);
        }

        var refus = simuler(corps);

        assertThat(refus.statusCode()).isEqualTo(429);
        assertThat(lire(refus).get("code").asString()).isEqualTo("TROP_DE_REQUETES");
        assertThat(refus.headers().firstValue("Retry-After")).hasValueSatisfying(v ->
                assertThat(Integer.parseInt(v)).isBetween(1, 60));
    }

    // ---------- Outils ----------

    private static LocalDate aujourdhui() {
        return LocalDate.now(ZoneId.of("Africa/Dakar"));
    }

    private Map<String, Object> requete() {
        var vehicule = new HashMap<String, Object>();
        vehicule.put("categorie", 1);
        vehicule.put("energie", "ESSENCE");
        vehicule.put("puissanceFiscaleCv", 8);
        vehicule.put("remorque", false);
        vehicule.put("nombrePlaces", 5);
        vehicule.put("valeurNeuve", 9_000_000);
        vehicule.put("valeurDeclaree", 6_000_000);
        var m = new HashMap<String, Object>();
        m.put("vehicule", vehicule);
        m.put("garanties", List.of("RC", "VOL", "BDG"));
        m.put("dureeMois", 12);
        m.put("dateDebut", aujourdhui().toString());
        return m;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> vehicule(Map<String, Object> requete) {
        return (Map<String, Object>) requete.get("vehicule");
    }

    private HttpResponse<String> simuler(Map<String, Object> corps) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/simulations/auto"))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps))).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }

    private void assertErreur(HttpResponse<String> r, int statut, String code, String champ) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(statut);
        var corps = lire(r);
        assertThat(corps.get("code").asString()).isEqualTo(code);
        assertThat(corps.get("erreurs").get(0).get("champ").asString()).isEqualTo(champ);
    }

    private static void assertLigne(JsonNode ligne, String garantie, String statut, Long montant) {
        assertThat(ligne.get("garantie").get("code").asString()).isEqualTo(garantie);
        assertThat(ligne.get("statut").asString()).as(garantie).isEqualTo(statut);
        if (montant == null) {
            assertThat(ligne.has("montant")).as(garantie + " sans montant").isFalse();
        } else {
            assertThat(ligne.get("montant").asLong()).as(garantie).isEqualTo(montant);
        }
    }

    private static List<String> codesCompagnies(JsonNode offres) {
        var codes = new ArrayList<String>();
        offres.forEach(o -> codes.add(o.get("compagnie").get("code").asString()));
        return codes;
    }
}
