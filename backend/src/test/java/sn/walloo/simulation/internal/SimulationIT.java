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
 * détail par compagnie et les erreurs du contrat. Données de démonstration de docs/ : chaque
 * compagnie accorde les 6 garanties Auto et a des frais (C10, T5).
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
    @Autowired org.springframework.jdbc.core.simple.JdbcClient jdbc;

    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void reinitialiserLimiteur() {
        limiteur.reinitialiser();
    }

    @Test
    void uneOffreCompleteParCompagnieAvecLeDetailEtLesFrais() throws Exception {
        var r = simuler(requete());

        assertThat(r.statusCode()).isEqualTo(200);
        var resultat = lire(r);
        assertThat(resultat.get("devise").asString()).isEqualTo("XOF");
        assertThat(resultat.get("dureeMois").asInt()).isEqualTo(12);
        assertThat(resultat.get("dateDebut").asString()).isEqualTo(aujourdhui().toString());
        var offres = resultat.get("offres");
        assertThat(codesCompagnies(offres)).containsExactly("ALLIANZ", "AXA", "NSIA");

        for (int i = 0; i < 3; i++) {
            var offre = offres.get(i);
            var compagnie = offre.get("compagnie").get("code").asString();
            var rc = baremes.primeAnnuelle(compagnie, "CAT1", Energie.ESSENCE, 8, false).getAsInt();
            assertLigne(offre.get("lignes").get(0), "RC", "ACCORDEE", (long) rc);
            assertLigne(offre.get("lignes").get(1), "VOL", "ACCORDEE", 12_600L);   // 0,21 % de 6 M
            assertLigne(offre.get("lignes").get(2), "BDG", "ACCORDEE", 15_000L);   // 8 CV
            assertThat(offre.get("totalPrimeGaranties").asLong()).as(compagnie).isEqualTo(rc + 12_600L + 15_000L);
            assertThat(offre.get("complete").asBoolean()).as(compagnie).isTrue();

            // Frais de démonstration (frais_compagnies.json) : coût d'acte, taxe 10 % (CUMUL), FGA 2,5 % (RC).
            var frais = offre.get("frais");
            assertThat(frais.size()).as(compagnie).isEqualTo(3);
            long totalFrais = 0;
            for (var f : frais) {
                totalFrais += f.get("montant").asLong();
            }
            assertThat(frais.get(2).get("code").asString()).isEqualTo("FGA");
            assertThat(frais.get(2).get("montant").asLong()).as(compagnie + " FGA")
                    .isEqualTo(new java.math.BigDecimal("0.025").multiply(java.math.BigDecimal.valueOf(rc))
                            .setScale(0, java.math.RoundingMode.HALF_UP).longValueExact());
            assertThat(offre.get("totalFrais").asLong()).isEqualTo(totalFrais);
            assertThat(offre.get("totalPrime").asLong()).isEqualTo(rc + 12_600L + 15_000L + totalFrais);
        }
        assertThat(offres.get(1).get("lignes").get(0).get("garantie").get("libelle").asString()).isEqualTo("Responsabilité civile");
        assertThat(offres.get(1).get("frais").get(0).get("montant").asLong()).isEqualTo(15_000);   // coût d'acte AXA
        assertThat(offres.get(2).get("frais").get(0).get("montant").asLong()).isEqualTo(12_000);   // coût d'acte NSIA
    }

    @Test
    void garantieNonAccordeeParUneCompagnie() throws Exception {
        jdbc.sql("UPDATE catalogue.compagnie_garantie SET actif = false WHERE code = 'NSIA-BDG'").update();
        try {
            var corps = requete();
            corps.put("compagnies", List.of("NSIA"));

            var nsia = lire(simuler(corps)).get("offres").get(0);

            assertLigne(nsia.get("lignes").get(2), "BDG", "NON_ACCORDEE", null);
            assertThat(nsia.get("complete").asBoolean()).isFalse();
            var rc = baremes.primeAnnuelle("NSIA", "CAT1", Energie.ESSENCE, 8, false).getAsInt();
            assertThat(nsia.get("totalPrimeGaranties").asLong()).isEqualTo(rc + 12_600L);
        } finally {
            jdbc.sql("UPDATE catalogue.compagnie_garantie SET actif = true WHERE code = 'NSIA-BDG'").update();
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
    void dateDeFinLibreAuProrataDesJours() throws Exception {
        var corps = requete();
        corps.put("compagnies", List.of("AXA"));
        var fin = aujourdhui().plusMonths(3).minusDays(1).plusDays(10);
        corps.put("dateFin", fin.toString()); // l'emporte sur dureeMois (12)

        var resultat = lire(simuler(corps));

        assertThat(resultat.get("dureeMois").asInt()).isEqualTo(3);
        assertThat(resultat.get("dureeJours").asInt()).isEqualTo(10);
        assertThat(resultat.get("dateFin").asString()).isEqualTo(fin.toString());
        // VOL annuel 12 600 : 12 600 × (3/12 + 10/365) = 3 495,2
        assertLigne(resultat.get("offres").get(0).get("lignes").get(1), "VOL", "ACCORDEE", 3_495L);

        var unJour = requete();
        unJour.put("compagnies", List.of("AXA"));
        unJour.put("dateFin", aujourdhui().toString());
        var jour = lire(simuler(unJour));
        assertThat(jour.get("dureeMois").asInt()).isZero();
        assertThat(jour.get("dureeJours").asInt()).isEqualTo(1);
        // VOL annuel 12 600 : 12 600 / 365 = 34,5 → 35
        assertLigne(jour.get("offres").get(0).get("lignes").get(1), "VOL", "ACCORDEE", 35L);

        var sansDuree = requete();
        sansDuree.remove("dureeMois");
        sansDuree.put("dateFin", aujourdhui().plusMonths(12).minusDays(1).toString());
        var annee = lire(simuler(sansDuree));
        assertThat(annee.get("dureeMois").asInt()).isEqualTo(12);
        assertThat(annee.get("dureeJours").asInt()).isZero();
    }

    @Test
    void dateDeFinHorsUnJourADouzeMoisRefusee() throws Exception {
        var tropLoin = requete();
        tropLoin.put("dateFin", aujourdhui().plusMonths(12).toString());
        assertErreur(simuler(tropLoin), 400, "VALIDATION_ECHOUEE", "dateFin");

        var avantLeDebut = requete();
        avantLeDebut.put("dateFin", aujourdhui().minusDays(1).toString());
        assertErreur(simuler(avantLeDebut), 400, "VALIDATION_ECHOUEE", "dateFin");

        var sansDuree = requete();
        sansDuree.remove("dureeMois");
        assertErreur(simuler(sansDuree), 400, "VALIDATION_ECHOUEE", "dureeMois");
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

    /** Moto (décision du 05/12/2026) : RC par engin et cylindrée ; mêmes compagnies que la voiture. */
    @Test
    void motoParCylindreeAvecLesCompagniesQuiAssurentLesMotos() throws Exception {
        var moto = requete();
        vehicule(moto).put("categorie", 5);
        vehicule(moto).put("puissanceFiscaleCv", 1);
        vehicule(moto).put("nombrePlaces", 2);
        vehicule(moto).put("valeurNeuve", 0);
        vehicule(moto).put("valeurDeclaree", 0);
        vehicule(moto).put("cylindreeCm3", 125);
        vehicule(moto).put("engin", "MOTO");
        vehicule(moto).put("usage", "PERSONNEL");
        moto.put("garanties", List.of("RC", "PJ", "IA"));
        moto.put("dureeMois", 3);

        var r = simuler(moto);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        var offres = lire(r).get("offres");
        assertThat(codesCompagnies(offres)).containsExactly("ALLIANZ", "AXA", "NSIA");
        var nsia = offres.get(2);
        assertLigne(nsia.get("lignes").get(0), "RC", "ACCORDEE", 6_500L);    // 26 000 F par an, 51 à 125 cm³
        assertLigne(nsia.get("lignes").get(1), "PJ", "ACCORDEE", 1_500L);
        assertLigne(nsia.get("lignes").get(2), "IA", "ACCORDEE", 1_000L);
        assertThat(nsia.get("complete").asBoolean()).isTrue();
        assertThat(nsia.get("totalPrime").asLong()).isEqualTo(23_263L);

        var triporteur = requete();
        triporteur.putAll(moto);
        var v = new HashMap<>(vehicule(moto));
        v.put("engin", "TRIPORTEUR");
        triporteur.put("vehicule", v);
        triporteur.put("compagnies", List.of("NSIA"));
        triporteur.put("garanties", List.of("RC"));
        triporteur.put("dureeMois", 12);
        assertLigne(lire(simuler(triporteur)).get("offres").get(0).get("lignes").get(0), "RC", "ACCORDEE", 42_000L);

        var sansCylindree = requete();
        sansCylindree.putAll(moto);
        var sc = new HashMap<>(vehicule(moto));
        sc.remove("cylindreeCm3");
        sansCylindree.put("vehicule", sc);
        assertErreur(simuler(sansCylindree), 400, "VALIDATION_ECHOUEE", "vehicule.cylindreeCm3");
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

    @Test
    void prixMinimumParPuissanceSansCompteNiLimite() throws Exception {
        var r = prixMinimum("puissanceCv=8&puissanceCv=2&puissanceCv=5");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).hasValueSatisfying(v -> assertThat(v).contains("max-age=600").contains("public"));
        var resultat = lire(r);
        assertThat(resultat.get("categorie").asInt()).isEqualTo(1);
        assertThat(resultat.get("dureeMois").asInt()).isEqualTo(12);
        var prix = resultat.get("prix");
        assertThat(prix.size()).isEqualTo(3);
        // Triées par puissance ; le minimum ne dépasse aucune offre « RC seule » de la même puissance.
        assertThat(prix.get(0).get("puissanceFiscaleCv").asInt()).isEqualTo(2);
        for (var p : prix) {
            var cv = p.get("puissanceFiscaleCv").asInt();
            var montant = p.get("montant").asLong();
            assertThat(montant).isPositive();
            for (var energie : List.of("ESSENCE", "DIESEL")) {
                var demande = requete();
                demande.put("garanties", List.of("RC"));
                vehicule(demande).put("puissanceFiscaleCv", cv);
                vehicule(demande).put("energie", energie);
                limiteur.reinitialiser();
                var offres = lire(simuler(demande)).get("offres");
                long plusBas = Long.MAX_VALUE;
                for (var o : offres) {
                    plusBas = Math.min(plusBas, o.get("totalPrime").asLong());
                    assertThat(montant).as(cv + " CV " + energie).isLessThanOrEqualTo(o.get("totalPrime").asLong());
                }
                if (energie.equals("ESSENCE")) {
                    assertThat(montant).isLessThanOrEqualTo(plusBas);
                }
            }
        }

        // Pas compté dans la limite des simulations : 15 appels de suite passent.
        for (int i = 0; i < 15; i++) {
            assertThat(prixMinimum("puissanceCv=5").statusCode()).isEqualTo(200);
        }
        assertErreur(prixMinimum("puissanceCv=0"), 400, "VALIDATION_ECHOUEE", "puissanceCv");
        assertErreur(prixMinimum("categorie=9&puissanceCv=5"), 400, "VALIDATION_ECHOUEE", "categorie");
    }

    @Test
    void categoriesDuBackOfficeEtCategorieDesactiveeRefusee() throws Exception {
        var r = categories();
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Cache-Control")).hasValueSatisfying(v -> assertThat(v).contains("max-age=300").contains("public"));
        var liste = lire(r);
        assertThat(liste.size()).isEqualTo(5);
        var voiture = liste.get(0);
        assertThat(voiture.get("numero").asInt()).isEqualTo(1);
        assertThat(voiture.get("titre").asString()).isEqualTo("Automobile");
        assertThat(voiture.get("sousTitre").asString()).isEqualTo("Particulier, tourisme, professionnel");
        assertThat(voiture.get("disponible").asBoolean()).isTrue();
        assertThat(liste.get(1).get("disponible").asBoolean()).as("CAT2 : pas de barème").isFalse();
        assertThat(liste.get(4).get("disponible").asBoolean()).as("CAT5 : barème moto").isTrue();

        // Désactivée au back office : retirée de la liste et plus simulée.
        jdbc.sql("UPDATE catalogue.sous_branche SET actif = false WHERE categorie = 'CAT1'").update();
        try {
            assertThat(lire(categories()).findValues("categorie").stream().map(JsonNode::asString)).doesNotContain("CAT1");
            assertErreur(simuler(requete()), 422, "CATEGORIE_NON_SUPPORTEE", "vehicule.categorie");
            assertErreur(prixMinimum("puissanceCv=5"), 422, "CATEGORIE_NON_SUPPORTEE", "categorie");
        } finally {
            jdbc.sql("UPDATE catalogue.sous_branche SET actif = true WHERE categorie = 'CAT1'").update();
        }
        assertThat(simuler(requete()).statusCode()).isEqualTo(200);
    }

    private HttpResponse<String> categories() throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/simulations/auto/categories")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> prixMinimum(String requete) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/simulations/auto/prix-minimum?" + requete)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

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
