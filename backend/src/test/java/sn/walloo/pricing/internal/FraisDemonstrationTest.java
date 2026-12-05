package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;

/** docs/tarification/frais_compagnies.json : frais de démonstration lisibles et cohérents (T5). */
class FraisDemonstrationTest {

    @Test
    void troisFraisParCompagnieSurLeModeleDeLaDecomposition() {
        var frais = new SynchronisationFrais(new ChargeurJsonc(), null, null, null).lire();

        assertThat(frais).hasSize(15);
        assertThat(frais).extracting(SynchronisationFrais.Frais::compagnie)
                .containsOnly("AXA", "NSIA", "ALLIANZ", "TERANGA", "BAOBAB");
        assertThat(frais).filteredOn(f -> f.code().equals("FGA"))
                .allSatisfy(f -> {
                    assertThat(f.tauxPourcent()).isEqualByComparingTo(new BigDecimal("2.5"));
                    assertThat(f.base()).isEqualTo("RC");
                });
        assertThat(frais).filteredOn(f -> f.code().equals("COUT_ACTE"))
                .extracting(SynchronisationFrais.Frais::montant).containsExactly(15_000L, 12_000L, 10_000L, 1_000L, 1_500L);
    }
}
