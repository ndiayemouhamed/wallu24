package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Caractérisation des fichiers de {@code docs/} tels que reçus.
 * Si un fichier source est corrigé, ce test échoue : mettre à jour le test et
 * questions-ouvertes.md (C1, C2) en même temps.
 */
class DonneesDeReferenceTest {

    private static final Path DOCS = Path.of("..", "docs");
    private final ChargeurJsonc chargeur = new ChargeurJsonc();

    @ParameterizedTest
    @ValueSource(strings = {
            "catalogue/branches.json", "catalogue/branches_generic.json", "catalogue/compagnies_assurance.json",
            "catalogue/garanties.json", "catalogue/sous-branches.json", "catalogue/sous-branches_generic.json",
            "rbac/permissions.json", "rbac/roles.json", "rbac/profiles.json",
            "tarification/tarif_auto_rc_nsia.json", "tarification/tarif_auto_rc_axa.json"})
    void fichierLisible(String fichier) {
        assertThat(chargeur.lire(DOCS.resolve(fichier)).isArray()).isTrue();
    }

    @Test
    void lesBaremesRcOntChacun500Lignes() {
        assertThat(chargeur.lire(DOCS.resolve("tarification/tarif_auto_rc_nsia.json")).size()).isEqualTo(500);
        assertThat(chargeur.lire(DOCS.resolve("tarification/tarif_auto_rc_axa.json")).size()).isEqualTo(500);
    }

    @Test
    void garantiesGenericEstInvalideLigne66() {
        // Garantie RV : "actif" sans valeur ligne 65, signalé ligne 66 (questions-ouvertes C1).
        assertThatThrownBy(() -> chargeur.lire(DOCS.resolve("catalogue/garanties_generic.json")))
                .isInstanceOf(JsoncInvalideException.class)
                .hasMessageContaining("line: 66");
    }

    @Test
    void donneesSimulationContient7SectionsDontUneInvalide() {
        var texte = lireTexte("catalogue/donnees-simulation.json");
        assertThat(Jsonc.sections(texte)).extracting(Jsonc.Section::titre).containsExactly(
                "CA", "Branche Generic / Type2Branche", "Branche", "Sous-Branche Généric",
                "Garanties Généric", "Sous-Branche", "Garanties");

        // Même défaut que garanties_generic.json (ligne 237, signalé ligne 238), C1.
        assertThatThrownBy(() -> chargeur.lireSections("donnees-simulation.json", texte))
                .isInstanceOf(JsoncInvalideException.class)
                .hasMessageContaining("[Garanties Généric]")
                .hasMessageContaining("line: 238");
    }

    private static String lireTexte(String fichier) {
        try {
            return java.nio.file.Files.readString(DOCS.resolve(fichier));
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }
}
