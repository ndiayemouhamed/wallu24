package sn.walloo.organisation.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** Critère de sortie L2-T2 : 5 % de 79 078 = 3 954 (écran « Offre d'assurance » du Figma, arrondi HALF_UP). */
class FraisOperationTest {

    @Test
    void cinqPourCentDeLaPrimeNetteArrondiAuFrancLePlusProche() {
        assertThat(FraisOperation.montant(79_078, new BigDecimal("5.00"))).isEqualTo(3_954);
        assertThat(FraisOperation.montant(10_010, new BigDecimal("5"))).isEqualTo(501);      // 500,5 → 501
        assertThat(FraisOperation.montant(10_009, new BigDecimal("5"))).isEqualTo(500);      // 500,45 → 500
        assertThat(FraisOperation.montant(123_457, new BigDecimal("2.75"))).isEqualTo(3_395); // 3 395,07
        assertThat(FraisOperation.montant(0, new BigDecimal("5"))).isZero();
        assertThat(FraisOperation.montant(79_078, BigDecimal.ZERO)).isZero();
    }

    @Test
    void refuseLesValeursHorsLimites() {
        assertThatThrownBy(() -> FraisOperation.montant(-1, BigDecimal.ONE)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FraisOperation.montant(1, new BigDecimal("100.01"))).isInstanceOf(IllegalArgumentException.class);
    }
}
