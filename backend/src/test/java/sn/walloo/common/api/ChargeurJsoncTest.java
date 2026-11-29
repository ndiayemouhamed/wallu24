package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class ChargeurJsoncTest {

    private final ChargeurJsonc chargeur = new ChargeurJsonc();

    @Test
    void litUnDocumentAvecCommentaire() {
        var noeud = chargeur.lire("essai", "// titre\n[{\"code\": \"RC\"}]");
        assertThat(noeud.get(0).get("code").asString()).isEqualTo("RC");
    }

    @Test
    void refuseUneCleSansValeurEnDonnantLaLigneDOrigine() {
        var texte = "// titre\n[\n {\"id\": 8,\n  \"actif\"\n }\n]";
        assertThatThrownBy(() -> chargeur.lire("garanties", texte))
                .isInstanceOf(JsoncInvalideException.class)
                .hasMessageStartingWith("garanties : ")
                .hasMessageContaining("line: 5");
    }

    @Test
    void refuseLesClesEnDouble() {
        assertThatThrownBy(() -> chargeur.lire("x", "{\"a\": 1, \"a\": 2}"))
                .isInstanceOf(JsoncInvalideException.class);
    }

    @Test
    void refusePlusieursDocumentsDansUnFichierSimple() {
        assertThatThrownBy(() -> chargeur.lire("x", "// A\n[1]\n// B\n[2]"))
                .isInstanceOf(JsoncInvalideException.class);
    }

    @Test
    void refuseUnFichierVide() {
        assertThatThrownBy(() -> chargeur.lire("x", "// rien\n"))
                .isInstanceOf(JsoncInvalideException.class)
                .hasMessageContaining("aucun contenu");
    }

    @Test
    void litLesSectionsDansLOrdre() {
        var sections = chargeur.lireSections("donnees", "// #### CA ####\n[1]\n// #### Branche ####\n[2, 3]");
        assertThat(sections).containsOnlyKeys("CA", "Branche");
        assertThat(sections.keySet()).containsExactly("CA", "Branche");
        assertThat(sections.get("Branche").size()).isEqualTo(2);
    }

    @Test
    void refuseUnTitreDeSectionEnDoubleOuUneSectionVide() {
        assertThatThrownBy(() -> chargeur.lireSections("d", "// A\n[1]\n// A\n[2]"))
                .hasMessageContaining("en double");
        assertThatThrownBy(() -> chargeur.lireSections("d", "// A\n\n// B\n[2]"))
                .hasMessageContaining("section vide");
    }
}
