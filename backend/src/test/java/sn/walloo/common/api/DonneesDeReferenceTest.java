package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Caractérisation des fichiers de {@code docs/}.
 * Si un fichier source change, ce test échoue : mettre à jour le test et
 * questions-ouvertes.md en même temps (C1, C4 et C5 ont été corrigés dans les sources).
 */
class DonneesDeReferenceTest {

    private static final Path DOCS = Path.of("..", "docs");
    private final ChargeurJsonc chargeur = new ChargeurJsonc();

    @ParameterizedTest
    @ValueSource(strings = {
            "catalogue/branches.json", "catalogue/branches_generic.json", "catalogue/compagnies_assurance.json",
            "catalogue/garanties.json", "catalogue/garanties_generic.json", "catalogue/sous-branches.json", "catalogue/sous-branches_generic.json",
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
    void garantieRemplacementVehiculeInactive() {
        // C1 : "actif" était sans valeur ; décision : RV inactive.
        assertThat(garantie(chargeur.lire(DOCS.resolve("catalogue/garanties_generic.json")), "RV")
                .get("actif").asBoolean()).isFalse();
    }

    @Test
    void protectionJuridiqueEstDefenseEtRecoursActive() {
        // C4 : « Défense et recours » du formulaire de simulation = garantie générique PJ.
        for (var garanties : java.util.List.of(
                chargeur.lire(DOCS.resolve("catalogue/garanties_generic.json")),
                chargeur.lireSections(DOCS.resolve("catalogue/donnees-simulation.json")).get("Garanties Généric"))) {
            var pj = garantie(garanties, "PJ");
            assertThat(pj.get("libelle").asString()).isEqualTo("Défense et recours");
            assertThat(pj.get("actif").asBoolean()).isTrue();
        }
    }

    @Test
    void brancheGeneriqueAutoAPourLibelleAuto() {
        // C5 : le libellé reprenait par erreur le texte de la RC.
        var branches = chargeur.lire(DOCS.resolve("catalogue/branches_generic.json"));
        assertThat(branches.get(0).get("typeBranche").asString()).isEqualTo("AUTO");
        assertThat(branches.get(0).get("libelle").asString()).isEqualTo("Auto");
    }

    @Test
    void donneesSimulationContient7SectionsValides() {
        var sections = chargeur.lireSections(DOCS.resolve("catalogue/donnees-simulation.json"));
        assertThat(sections.keySet()).containsExactly(
                "CA", "Branche Generic / Type2Branche", "Branche", "Sous-Branche Généric",
                "Garanties Généric", "Sous-Branche", "Garanties");
        assertThat(garantie(sections.get("Garanties Généric"), "RV").get("actif").asBoolean()).isFalse();
        assertThat(sections.get("Branche Generic / Type2Branche").get(0).get("libelle").asString()).isEqualTo("Auto");
    }

    private static JsonNode garantie(JsonNode garanties, String code) {
        for (var g : garanties) {
            if (code.equals(g.get("code").asString())) {
                return g;
            }
        }
        throw new AssertionError("garantie " + code + " absente");
    }
}
