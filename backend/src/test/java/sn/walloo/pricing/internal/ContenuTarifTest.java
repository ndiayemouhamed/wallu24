package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.internal.ContenuTarif.PlageRc;

/** Barème RC par puissance : les motos (CAT5) ont leur propre barème par cylindrée. */
class ContenuTarifTest {

    private static List<ErreurChamp> erreurs(String categorie) {
        var plage = new PlageRc(categorie, Energie.ESSENCE, false, 1, 10, 20_000);
        return new ContenuTarif(List.of(plage), List.of(), List.of()).erreursDeForme();
    }

    @Test
    void plageEnCv_acceptePourCat1aCat4() {
        assertThat(erreurs("CAT1")).isEmpty();
        assertThat(erreurs("CAT4")).isEmpty();
    }

    @Test
    void plageEnCv_refuseeEnCat5() {
        assertThat(erreurs("CAT5")).extracting(ErreurChamp::message)
                .containsExactly("CAT5 (motos) : utiliser le barème RC par cylindrée");
    }
}
