package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Energie;

/** Lecture des barèmes RC : trois grilles complètes de 500 lignes (5 énergies × 50 CV × remorque O/N). */
class BaremesRcTest {

    @Test
    void troisGrillesCompletesEnCategorie1() {
        var lignes = new LecteurBaremesRc(new ChargeurJsonc()).lire();

        assertThat(lignes).hasSize(1500);
        assertThat(lignes.stream().collect(Collectors.groupingBy(LecteurBaremesRc.Ligne::compagnie, Collectors.counting())))
                .containsOnly(java.util.Map.entry("AXA", 500L), java.util.Map.entry("NSIA", 500L),
                        java.util.Map.entry("ALLIANZ", 500L));
        assertThat(lignes).allMatch(l -> l.categorie().equals("CAT1"));
        assertThat(lignes).filteredOn(l -> l.compagnie().equals("NSIA") && l.energie() == Energie.ESSENCE
                        && l.puissanceCv() == 1 && !l.remorque())
                .singleElement().extracting(LecteurBaremesRc.Ligne::montant).isEqualTo(56402);
    }

    @Test
    void energiesDesBaremes() {
        assertThat(Energie.depuisBareme("ESSENCE/ELECT")).isEqualTo(Energie.HYBRIDE_ESSENCE);
        assertThat(Energie.depuisBareme("DIESEL/ELECT")).isEqualTo(Energie.HYBRIDE_DIESEL);
        assertThat(Energie.depuisBareme("100% ELECT")).isEqualTo(Energie.ELECTRIQUE);
        assertThat(Energie.depuisBareme("GPL")).isNull();
    }
}
