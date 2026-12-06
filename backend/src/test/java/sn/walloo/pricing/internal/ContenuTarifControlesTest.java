package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;
import sn.walloo.pricing.internal.CalculPrime.BaseFrais;
import sn.walloo.pricing.internal.CalculPrime.TypeFrais;
import sn.walloo.pricing.internal.ContenuTarif.FraisTarif;
import sn.walloo.pricing.internal.ContenuTarif.PlageRc;
import sn.walloo.pricing.internal.ContenuTarif.TrancheMoto;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Contenu d'une version de tarif : erreurs de forme, contrôles avant publication et calculs. */
class ContenuTarifControlesTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final int CV_MAX = ContenuTarif.CV_MAX;

    private static JsonNode json(String texte) {
        return JSON.readTree(texte);
    }

    private static List<String> messages(List<ErreurChamp> erreurs) {
        return erreurs.stream().map(e -> e.champ() + " : " + e.message()).toList();
    }

    /** Une catégorie complète : toutes les énergies, sans remorque, de 1 à CV_MAX en deux plages. */
    private static List<PlageRc> categorieComplete(String categorie) {
        var plages = new ArrayList<PlageRc>();
        for (var energie : Energie.values()) {
            plages.add(new PlageRc(categorie, energie, false, 1, 10, 50_000));
            plages.add(new PlageRc(categorie, energie, false, 11, CV_MAX, 80_000));
        }
        return plages;
    }

    private static final FraisTarif FGA = new FraisTarif(1, "FGA", "Fonds de garantie", "TAUX", "2.5", "RC", null);
    private static final FraisTarif POLICE = new FraisTarif(2, "POLICE", "Coût de police", "MONTANT", null, null, 15_000L);

    // ---------- Forme ----------

    @Test
    void formeValide_sansErreur() {
        var contenu = new ContenuTarif(categorieComplete("CAT1"),
                List.of(json("{\"categorie\":\"CAT1\",\"garantie\":\"VOL\",\"methode\":\"MONTANT_FIXE\",\"montant\":5000}")),
                List.of(FGA, POLICE), List.of(new TrancheMoto(Engin.MOTO, 1, null, 26_000)));
        assertThat(contenu.erreursDeForme()).isEmpty();
    }

    @Test
    void formeDesPlagesRc() {
        var contenu = new ContenuTarif(List.of(
                new PlageRc(null, null, false, 0, 60, 0),
                new PlageRc("CAT9", Energie.DIESEL, false, 10, 5, 1)), List.of(), List.of());
        assertThat(messages(contenu.erreursDeForme())).containsExactly(
                "rc[0] : catégorie attendue de CAT1 à CAT4",
                "rc[0] : énergie absente",
                "rc[0] : plage de puissance invalide (0 à 60 CV, entre 1 et 50)",
                "rc[0] : la prime doit être positive",
                "rc[1] : catégorie attendue de CAT1 à CAT4",
                "rc[1] : plage de puissance invalide (10 à 5 CV, entre 1 et 50)");
    }

    @Test
    void formeDesTranchesMoto() {
        var contenu = new ContenuTarif(List.of(), List.of(), List.of(), List.of(
                new TrancheMoto(null, 0, null, 0),
                new TrancheMoto(Engin.MOTO, 200, 100, 1),
                new TrancheMoto(Engin.TRIPORTEUR, 1, 6000, 1)));
        assertThat(messages(contenu.erreursDeForme())).containsExactly(
                "rcMoto[0] : engin MOTO ou TRIPORTEUR attendu",
                "rcMoto[0] : tranche de cylindrée invalide (0 à plus cm³, entre 1 et 5000)",
                "rcMoto[0] : la prime doit être positive",
                "rcMoto[1] : tranche de cylindrée invalide (200 à 100 cm³, entre 1 et 5000)",
                "rcMoto[2] : tranche de cylindrée invalide (1 à 6000 cm³, entre 1 et 5000)");
    }

    @Test
    void formeDesRegles_invalideOuEnDouble() {
        var vol = "{\"categorie\":\"CAT1\",\"garantie\":\"VOL\",\"methode\":\"MONTANT_FIXE\",\"montant\":5000}";
        var contenu = new ContenuTarif(List.of(), List.of(json(vol), json(vol),
                json("{\"categorie\":\"CAT1\",\"garantie\":\"RC\",\"methode\":\"MONTANT_FIXE\",\"montant\":1}")), List.of());
        assertThat(messages(contenu.erreursDeForme())).containsExactly(
                "regles[1] : règle en double pour CAT1/VOL",
                "regles[2] : la RC se tarife par barème, pas par règle");
    }

    @Test
    void formeDesFrais() {
        var contenu = new ContenuTarif(List.of(), List.of(), List.of(
                FGA,
                new FraisTarif(1, "FGA", " ", "MONTANT", null, null, 10L),
                new FraisTarif(0, "taxe", "x".repeat(101), "TAUX", "abc", "RC", null),
                new FraisTarif(3, null, "Taxe", "TAUX", "120", "RC", null),
                new FraisTarif(4, "T4", "Taxe", "TAUX", "1.23456", "RC", null),
                new FraisTarif(5, "T5", "Taxe", "TAUX", "1", "PRIME", null),
                new FraisTarif(6, "T6", "Taxe", "TAUX", "1", "RC", 10L),
                new FraisTarif(7, "T7", "Taxe", "MONTANT", "1", null, 10L),
                new FraisTarif(8, "T8", "Taxe", "MONTANT", null, null, -1L),
                new FraisTarif(9, "T9", "Taxe", null, null, null, null)));
        assertThat(messages(contenu.erreursDeForme())).containsExactly(
                "frais[1] : code en double : FGA",
                "frais[1] : ordre absent ou en double",
                "frais[1] : libellé obligatoire (100 caractères au plus)",
                "frais[2] : code en majuscules (ex. FGA)",
                "frais[2] : ordre absent ou en double",
                "frais[2] : libellé obligatoire (100 caractères au plus)",
                "frais[2] : taux en pourcentage attendu (ex. 2.5)",
                "frais[3] : code en majuscules (ex. FGA)",
                "frais[3] : taux entre 0 et 100, 4 décimales au plus",
                "frais[4] : taux entre 0 et 100, 4 décimales au plus",
                "frais[5] : base RC, GARANTIES ou CUMUL attendue, sans montant",
                "frais[6] : base RC, GARANTIES ou CUMUL attendue, sans montant",
                "frais[7] : montant entier positif attendu, sans taux ni base",
                "frais[8] : montant entier positif attendu, sans taux ni base",
                "frais[9] : type MONTANT ou TAUX attendu");
    }

    @Test
    void parametre_tauxAvecVirgule() {
        var p = ContenuTarif.parametre(new FraisTarif(1, "TVA", "TVA", "TAUX", " 18,5 ", "CUMUL", null));
        assertThat(p.type()).isEqualTo(TypeFrais.TAUX);
        assertThat(p.tauxPourcent()).isEqualByComparingTo("18.5");
        assertThat(p.base()).isEqualTo(BaseFrais.CUMUL);
        assertThatThrownBy(() -> ContenuTarif.parametre(new FraisTarif(1, "TVA", "TVA", "TAUX", null, "RC", null)))
                .hasMessage("taux en pourcentage attendu (ex. 2.5)");
    }

    // ---------- Contrôles avant publication ----------

    @Test
    void anomalies_aucunePourUnTarifComplet() {
        var contenu = new ContenuTarif(categorieComplete("CAT1"), List.of(), List.of(FGA), List.of(
                new TrancheMoto(Engin.MOTO, 1, 125, 20_000), new TrancheMoto(Engin.MOTO, 126, null, 30_000)));
        assertThat(contenu.anomalies(Set.of("CAT1"), Set.of(Engin.MOTO))).isEmpty();
        assertThat(contenu.anomalies(Set.of())).isEmpty();
    }

    @Test
    void anomalies_baremeVide() {
        assertThat(new ContenuTarif(List.of(), List.of(), List.of()).anomalies(Set.of()))
                .containsExactly("Le barème RC est vide.");
    }

    @Test
    void anomalies_chevauchementTrouEtFinManquante() {
        var plages = new ArrayList<>(categorieComplete("CAT2"));
        plages.removeIf(p -> p.energie() == Energie.ESSENCE);
        plages.add(new PlageRc("CAT2", Energie.ESSENCE, false, 1, 10, 50_000));
        plages.add(new PlageRc("CAT2", Energie.ESSENCE, false, 8, 20, 60_000));
        plages.add(new PlageRc("CAT2", Energie.ESSENCE, false, 25, 40, 70_000));
        plages.add(new PlageRc("CAT2", Energie.DIESEL, true, 1, 30, 90_000));
        var contenu = new ContenuTarif(plages, List.of(), List.of());
        assertThat(contenu.anomalies(Set.of("CAT1", "CAT2"))).containsExactly(
                "CAT2 · DIESEL · avec remorque : aucune prime de 31 à 50 CV.",
                "CAT2 · ESSENCE : plages qui se chevauchent à 8 CV.",
                "CAT2 · ESSENCE : aucune prime de 21 à 24 CV.",
                "CAT2 · ESSENCE : aucune prime de 41 à 50 CV.",
                "CAT1 : catégorie présente dans la version publiée mais absente de celle-ci.");
    }

    @Test
    void anomalies_energieManquante() {
        var plages = new ArrayList<>(categorieComplete("CAT3"));
        plages.removeIf(p -> p.energie() == Energie.ELECTRIQUE);
        assertThat(new ContenuTarif(plages, List.of(), List.of()).anomalies(Set.of()))
                .containsExactly("CAT3 : aucune prime pour l'énergie ELECTRIQUE.");
    }

    @Test
    void anomalies_baremeMoto() {
        var contenu = new ContenuTarif(categorieComplete("CAT1"), List.of(), List.of(), List.of(
                new TrancheMoto(Engin.MOTO, 1, 125, 20_000),
                new TrancheMoto(Engin.MOTO, 100, 200, 25_000),
                new TrancheMoto(Engin.MOTO, 250, null, 30_000),
                new TrancheMoto(Engin.MOTO, 500, 600, 35_000)));
        assertThat(contenu.anomalies(Set.of(), Set.of(Engin.MOTO, Engin.TRIPORTEUR))).containsExactly(
                "Moto · MOTO : tranches qui se chevauchent à 100 cm³.",
                "Moto · MOTO : aucune prime de 201 à 249 cm³.",
                "Moto · MOTO : tranche après une tranche sans limite (500 cm³).",
                "Moto · TRIPORTEUR : engin présent dans la version publiée mais absent de celle-ci.");
    }

    @Test
    void anomalies_derniereTrancheMotoBornee() {
        var contenu = new ContenuTarif(categorieComplete("CAT1"), List.of(), List.of(),
                List.of(new TrancheMoto(Engin.TRIPORTEUR, 1, 300, 40_000)));
        assertThat(contenu.anomalies(Set.of()))
                .containsExactly("Moto · TRIPORTEUR : la dernière tranche doit être sans limite (au-delà de 300 cm³).");
    }

    // ---------- Calculs ----------

    @Test
    void primes_rcPlafonneeA50CvEtMotoParTranche() {
        var contenu = new ContenuTarif(categorieComplete("CAT1"), List.of(), List.of(), List.of(
                new TrancheMoto(Engin.MOTO, 1, 125, 20_000), new TrancheMoto(Engin.MOTO, 126, null, 30_000)));
        assertThat(contenu.primeRc("CAT1", Energie.DIESEL, 7, false)).isEqualTo(50_000L);
        assertThat(contenu.primeRc("CAT1", Energie.DIESEL, 90, false)).isEqualTo(80_000L);
        assertThat(contenu.primeRc("CAT1", Energie.DIESEL, 7, true)).isNull();
        assertThat(contenu.primeRcMoto(Engin.MOTO, 125)).isEqualTo(20_000L);
        assertThat(contenu.primeRcMoto(Engin.MOTO, 1200)).isEqualTo(30_000L);
        assertThat(contenu.primeRcMoto(Engin.TRIPORTEUR, 125)).isNull();
        assertThat(contenu.engins()).containsExactly(Engin.MOTO);
        assertThat(contenu.categories()).containsExactly("CAT1");
    }

    @Test
    void reglesEtFrais_dansLOrdreDeCalcul() {
        var contenu = new ContenuTarif(List.of(),
                List.of(json("{\"categorie\":\"CAT2\",\"garantie\":\"BDG\",\"methode\":\"MONTANT_FIXE\",\"montant\":9000}")),
                List.of(POLICE, FGA));
        assertThat(contenu.reglesParCle()).containsOnlyKeys("CAT2/BDG");
        assertThat(contenu.parametresFrais()).extracting(CalculPrime.ParametreFrais::code).containsExactly("FGA", "POLICE");
        assertThat(contenu.parametresFrais().get(1).montant()).isEqualTo(15_000L);
        assertThat(contenu.parametresFrais().get(0).tauxPourcent()).isEqualByComparingTo(new BigDecimal("2.5"));
    }

    @Test
    void lignesEtPlages_allerRetour() {
        var plages = List.of(
                new PlageRc("CAT1", Energie.ESSENCE, false, 1, 3, 10_000),
                new PlageRc("CAT1", Energie.ESSENCE, false, 4, 5, 12_000),
                new PlageRc("CAT1", Energie.ESSENCE, true, 1, 2, 15_000));
        var lignes = new ContenuTarif(plages, List.of(), List.of()).lignesRc("AXA", "brouillon");
        assertThat(lignes).hasSize(7);
        assertThat(lignes.getFirst()).isEqualTo(new LecteurBaremesRc.Ligne("AXA", "CAT1", Energie.ESSENCE, 1, false, 10_000, "brouillon"));
        assertThat(ContenuTarif.enPlages(lignes)).containsExactlyElementsOf(plages);
        assertThat(ContenuTarif.enPlages(List.of())).isEmpty();
    }

    @Test
    void enTranches_trieesParEnginPuisCylindree() {
        var tranches = ContenuTarif.enTranches(List.of(
                new LecteurBaremesMoto.Ligne("AXA", Engin.TRIPORTEUR, 1, null, 40_000, "f"),
                new LecteurBaremesMoto.Ligne("AXA", Engin.MOTO, 126, null, 30_000, "f"),
                new LecteurBaremesMoto.Ligne("AXA", Engin.MOTO, 1, 125, 20_000, "f")));
        assertThat(tranches).containsExactly(
                new TrancheMoto(Engin.MOTO, 1, 125, 20_000),
                new TrancheMoto(Engin.MOTO, 126, null, 30_000),
                new TrancheMoto(Engin.TRIPORTEUR, 1, null, 40_000));
    }
}
