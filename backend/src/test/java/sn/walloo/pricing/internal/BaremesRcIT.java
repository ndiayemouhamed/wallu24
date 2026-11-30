package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.support.PostgresTestcontainer;

/**
 * Critère de sortie T8 : les barèmes chargés en base restituent chacune des lignes des
 * fichiers sources sans écart. Le test relit directement les JSON de docs/tarification.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class BaremesRcIT {

    private static final Path TARIFICATION = Path.of("..", "docs", "tarification");

    @Autowired BaremesRc baremes;

    @Test
    void chaqueLigneDesFichiersEstRestitueeSansEcart() throws Exception {
        var chargeur = new ChargeurJsonc();
        int verifiees = 0;
        for (var fichier : new String[] {"tarif_auto_rc_nsia.json", "tarif_auto_rc_axa.json", "tarif_auto_rc_allianz.json"}) {
            var lignes = chargeur.lire(fichier, Files.readString(TARIFICATION.resolve(fichier)));
            for (var l : lignes) {
                var attendu = l.get("tarif").asInt();
                var obtenu = baremes.primeAnnuelle(l.get("compagnie").asString(), "CAT1",
                        Energie.depuisBareme(l.get("param1").asString()), Integer.parseInt(l.get("param2").asString()),
                        "O".equals(l.get("param3").asString()));
                assertThat(obtenu).as(fichier + " " + l).hasValue(attendu);
                verifiees++;
            }
        }
        assertThat(verifiees).isEqualTo(1500);
    }

    @Test
    void auDelaDeCinquanteChevauxLeTarifCinquanteSApplique() {
        var a50 = baremes.primeAnnuelle("AXA", "CAT1", Energie.DIESEL, 50, true);
        assertThat(a50).isPresent();
        assertThat(baremes.primeAnnuelle("AXA", "CAT1", Energie.DIESEL, 51, true)).isEqualTo(a50);
        assertThat(baremes.primeAnnuelle("AXA", "CAT1", Energie.DIESEL, 300, true)).isEqualTo(a50);
    }

    @Test
    void sansBaremeOuPuissanceInvalide() {
        assertThat(baremes.primeAnnuelle("INCONNUE", "CAT1", Energie.ESSENCE, 5, false)).isEqualTo(OptionalInt.empty());
        assertThat(baremes.primeAnnuelle("AXA", "CAT2", Energie.ESSENCE, 5, false)).isEmpty();
        assertThat(baremes.categorieCouverte("CAT1")).isTrue();
        assertThat(baremes.categorieCouverte("CAT2")).isFalse();
        assertThatThrownBy(() -> baremes.primeAnnuelle("AXA", "CAT1", Energie.ESSENCE, 0, false))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
