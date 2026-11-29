package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class JsoncTest {

    @Test
    void retireLesLignesDeCommentaireEnGardantLesNumerosDeLigne() {
        var texte = "// #### Titre ####\n[\n  {\"a\": 1}\n]";
        var resultat = Jsonc.retirerCommentaires(texte);

        assertThat(resultat).isEqualTo("\n[\n  {\"a\": 1}\n]");
        assertThat(resultat.lines().count()).isEqualTo(texte.lines().count());
    }

    @Test
    void neTouchePasAuxDoubleBarresDansLesValeurs() {
        var texte = "{\"site\": \"https://walloo.sn\"} // pas une ligne de commentaire";
        assertThat(Jsonc.retirerCommentaires(texte)).isEqualTo(texte);
    }

    @Test
    void commentaireIndenteEtFinsDeLigneWindows() {
        assertThat(Jsonc.retirerCommentaires("[\r\n   // note\r\n1]")).isEqualTo("[\n\n1]");
    }

    @Test
    void decoupeEnSectionsTitrees() {
        var texte = """
                // #### CA ####
                [1]
                // #### Branche Generic / Type2Branche
                [2]
                """;
        var sections = Jsonc.sections(texte);

        assertThat(sections).extracting(Jsonc.Section::titre).containsExactly("CA", "Branche Generic / Type2Branche");
        assertThat(sections).extracting(Jsonc.Section::ligneTitre).containsExactly(1, 3);
        // Le contenu de la 2e section commence à la ligne 4, comme dans le fichier.
        assertThat(sections.get(1).contenu().lines().toList()).element(3).isEqualTo("[2]");
    }

    @Test
    void texteAvantLePremierCommentaire() {
        var sections = Jsonc.sections("[0]\n// Suite\n[1]");
        assertThat(sections).extracting(Jsonc.Section::titre).containsExactly("", "Suite");
    }

    @Test
    void sectionTitreeVideConservee() {
        var sections = Jsonc.sections("// A\n\n// B\n[1]");
        assertThat(sections.get(0).estVide()).isTrue();
    }

    @Test
    void bomIgnore() {
        assertThat(Jsonc.retirerCommentaires("﻿// x\n[]")).isEqualTo("\n[]");
    }
}
