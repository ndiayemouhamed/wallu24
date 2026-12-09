package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Duree;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.MoteurTarification.Frais;
import sn.walloo.pricing.api.MoteurTarification.Vehicule;
import sn.walloo.pricing.internal.CalculPrime.BaseFrais;
import sn.walloo.pricing.internal.CalculPrime.ParametreFrais;
import sn.walloo.pricing.internal.CalculPrime.Regle;
import sn.walloo.pricing.internal.CalculPrime.TypeFrais;

/** Méthodes de calcul (règles du classeur), prorata, arrondi et frais, sans base de données. */
class CalculPrimeTest {

    private final Map<String, Regle> regles = new LecteurReglesGaranties(new ChargeurJsonc()).lire().stream()
            .collect(Collectors.toMap(r -> r.categorie() + "/" + r.garantie(), Function.identity()));

    private static Vehicule cat1(int cv, long valeurDeclaree) {
        return new Vehicule("CAT1", Energie.ESSENCE, cv, false, valeurDeclaree, valeurDeclaree);
    }

    private long annuel(String regle, Vehicule v) {
        return CalculPrime.prorata(CalculPrime.primeAnnuelle(regles.get(regle), v).orElseThrow(), 12);
    }

    @Test
    void lesReglesDuClasseurSontChargees() {
        assertThat(regles).hasSize(24);
        assertThat(regles.keySet()).filteredOn(k -> k.startsWith("CAT5/"))
                .containsExactlyInAnyOrder("CAT5/PJ", "CAT5/IA", "CAT5/VOL", "CAT5/INC");   // moto (05/12/2026)
    }

    @Test
    void volEtIncendieAuTauxAvecMinimum() {
        assertThat(annuel("CAT1/VOL", cat1(5, 5_000_000))).isEqualTo(10_500);      // 0,21 %
        assertThat(annuel("CAT1/VOL", cat1(5, 500_000))).isEqualTo(1_680);         // 1 050 < minimum
        assertThat(annuel("CAT1/INC", cat1(5, 5_000_000))).isEqualTo(18_500);      // 0,37 %
        assertThat(annuel("CAT1/INC", cat1(5, 100_000))).isEqualTo(3_000);         // minimum
        assertThat(annuel("CAT2/INC", new Vehicule("CAT2", Energie.DIESEL, 5, false, 0, 100_000))).isEqualTo(640);   // pas de minimum
    }

    @Test
    void brisDeGlaceParPlageDePuissance() {
        assertThat(annuel("CAT1/BDG", cat1(1, 0))).isEqualTo(15_000);
        assertThat(annuel("CAT1/BDG", cat1(10, 0))).isEqualTo(15_000);
        assertThat(annuel("CAT1/BDG", cat1(11, 0))).isEqualTo(25_000);
        assertThat(annuel("CAT1/BDG", cat1(15, 0))).isEqualTo(25_000);
        assertThat(annuel("CAT1/BDG", cat1(16, 0))).isEqualTo(35_000);
        assertThat(annuel("CAT1/BDG", cat1(120, 0))).isEqualTo(35_000);
    }

    @Test
    void avanceSurRecoursSurUnCapitalPlafonne() {
        assertThat(annuel("CAT1/ASR", cat1(5, 1_000_000))).isEqualTo(15_000);      // 3 % de 50 % de 1 M
        assertThat(annuel("CAT1/ASR", cat1(5, 4_000_000))).isEqualTo(30_000);      // capital plafonné à 1 M
    }

    @Test
    void defenseEtRecoursForfaitaire() {
        assertThat(annuel("CAT1/PJ", cat1(5, 0))).isEqualTo(4_800);
        assertThat(annuel("CAT5/PJ", new Vehicule("CAT5", Energie.ESSENCE, 1, false, 0, 0))).isEqualTo(6_000);
    }

    @Test
    void prorataAuMoisArrondiALEntier() {
        var annuelle = new BigDecimal("10500");
        assertThat(CalculPrime.prorata(annuelle, 12)).isEqualTo(10_500);
        assertThat(CalculPrime.prorata(annuelle, 6)).isEqualTo(5_250);
        assertThat(CalculPrime.prorata(annuelle, 1)).isEqualTo(875);
        assertThat(CalculPrime.prorata(new BigDecimal("56402"), 7)).isEqualTo(32_901);   // 394 814 / 12 = 32 901,17
        assertThat(CalculPrime.prorata(new BigDecimal("18"), 1)).isEqualTo(2);           // 1,5 → 2
        assertThatThrownBy(() -> CalculPrime.prorata(annuelle, 13)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CalculPrime.prorata(annuelle, 0)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void prorataDesJoursAuDelaDesMoisEntiers() {
        var annuelle = new BigDecimal("36500");
        assertThat(CalculPrime.prorata(annuelle, new Duree(12, 0))).isEqualTo(36_500);
        assertThat(CalculPrime.prorata(annuelle, new Duree(1, 0))).isEqualTo(3_042);       // 3 041,67
        assertThat(CalculPrime.prorata(annuelle, new Duree(3, 10))).isEqualTo(10_125);     // 9 125 + 1 000
        assertThat(CalculPrime.prorata(new BigDecimal("12600"), new Duree(3, 10))).isEqualTo(3_495); // 3 495,2
        assertThat(CalculPrime.prorata(annuelle, new Duree(0, 1))).isEqualTo(100);
    }

    @Test
    void dureeEntreDeuxDates() {
        var debut = LocalDate.of(2026, 12, 9);
        assertThat(Duree.entre(debut, LocalDate.of(2027, 12, 8))).isEqualTo(new Duree(12, 0));
        assertThat(Duree.entre(debut, LocalDate.of(2027, 3, 8))).isEqualTo(new Duree(3, 0));
        assertThat(Duree.entre(debut, LocalDate.of(2027, 3, 20))).isEqualTo(new Duree(3, 12));
        assertThat(Duree.entre(debut, LocalDate.of(2027, 1, 7))).isEqualTo(new Duree(0, 30));
        assertThat(new Duree(3, 12).fin(debut)).isEqualTo(LocalDate.of(2027, 3, 20));
        // 31 janvier + 1 mois = 28 février : fin du mois entier le 27, puis jours
        assertThat(Duree.entre(LocalDate.of(2027, 1, 31), LocalDate.of(2027, 2, 28))).isEqualTo(new Duree(1, 1));
        assertThatThrownBy(() -> Duree.entre(debut, LocalDate.of(2027, 12, 9))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Duree.entre(debut, LocalDate.of(2026, 12, 8))).isInstanceOf(IllegalArgumentException.class);
    }

    /**
     * Décomposition_prime_AUTO.docx : prime nette 853 737 dont RC 65 513 ; coût d'acte 15 000 ;
     * taxes d'enregistrement 86 874 ; FGA 2,5 % 1 638 ; total TTC 957 249 ; frais Walloo24 4 000 ;
     * total à payer 961 249. Les trois bases (RC, CUMUL, fixe) reproduisent le document à l'unité.
     */
    @Test
    void lesFraisReproduisentLaDecompositionFournie() {
        var parametres = List.of(
                new ParametreFrais("COUT_ACTE", "Coût d'acte", TypeFrais.MONTANT, null, null, 15_000L),
                new ParametreFrais("TAXE_ENREGISTREMENT", "Taxes d'enregistrement", TypeFrais.TAUX, new BigDecimal("10"), BaseFrais.CUMUL, null),
                new ParametreFrais("FGA", "Fonds de garantie automobile", TypeFrais.TAUX, new BigDecimal("2.5"), BaseFrais.RC, null));

        var frais = CalculPrime.frais(parametres, 65_513, 853_737);

        assertThat(frais).extracting(Frais::montant).containsExactly(15_000L, 86_874L, 1_638L);
        assertThat(853_737 + frais.stream().mapToLong(Frais::montant).sum()).isEqualTo(957_249);

        var avecWalloo = new java.util.ArrayList<>(parametres);
        avecWalloo.add(new ParametreFrais("FRAIS_WALLOO24", "Frais Walloo24", TypeFrais.MONTANT, null, null, 4_000L));
        assertThat(853_737 + CalculPrime.frais(avecWalloo, 65_513, 853_737).stream().mapToLong(Frais::montant).sum())
                .isEqualTo(961_249);
    }

    @Test
    void sansFraisParametresRienNestAjoute() {
        assertThat(CalculPrime.frais(List.of(), 50_000, 100_000)).isEmpty();
    }
}
