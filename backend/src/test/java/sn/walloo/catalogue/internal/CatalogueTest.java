package sn.walloo.catalogue.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;

/** docs/catalogue : défauts des sources détectés, catalogue corrigé cohérent (C6, C7). */
class CatalogueTest {

    private final LecteurCatalogue lecteur = new LecteurCatalogue(new ChargeurJsonc());

    @Test
    void lesSourcesBrutesOntExactementLesDefautsConnus() {
        var brut = lecteur.lire();

        assertThat(ControleCatalogue.anomalies(brut)).containsExactlyInAnyOrder(
                "produit de sous-branche NSIA-CAT1 : catégorie inconnue CAT",    // C7
                "produit de sous-branche NSIA-CAT2 : catégorie inconnue CAT");   // C7
    }

    @Test
    void leCatalogueCorrigeEstCoherent() {
        var ref = SynchronisationCatalogue.referentielCorrige(lecteur);

        assertThat(ref.compagnies()).extracting(ReferentielCatalogue.Compagnie::code)
                .containsExactly("AXA", "NSIA", "ALLIANZ", "TERANGA", "BAOBAB");             // C6 (2 fictives, moto)
        assertThat(ref.branches()).hasSize(4);
        assertThat(ref.sousBranches()).extracting(ReferentielCatalogue.SousBranche::categorie)
                .containsExactly("CAT1", "CAT2", "CAT3", "CAT4", "CAT5");
        assertThat(ref.garanties()).hasSize(13);
        assertThat(ref.produitsSousBranche()).extracting(ReferentielCatalogue.ProduitSousBranche::categorie)
                .containsExactly("CAT1", "CAT2", "CAT1", "CAT2", "CAT1", "CAT2", "CAT5", "CAT5"); // C7 (NSIA)
        assertThat(ref.garantiesCompagnies()).hasSize(28);  // C10 : 6 garanties × 3 compagnies + 5 garanties moto × 2 fictives
        assertThat(ref.produitsBranche()).filteredOn(p -> p.compagnie().equals("ALLIANZ")).hasSize(1);
        assertThat(ControleCatalogue.anomalies(ref)).isEmpty();
    }

    @Test
    void lesCorrectionsSontIdempotentes() {
        var une = ControleCatalogue.corriger(lecteur.lire());
        assertThat(ControleCatalogue.corriger(une)).isEqualTo(une);
    }

    @Test
    void codeCompagnieDeduitDuNom() {
        assertThat(LecteurCatalogue.codeCompagnie("Axa Senegal")).isEqualTo("AXA");
        assertThat(LecteurCatalogue.codeCompagnie(" NSIA Senegal ")).isEqualTo("NSIA");
        assertThat(LecteurCatalogue.codeCompagnie("Sénégalaise d'assurance")).isEqualTo("SENEGALAISE");
    }

    @Test
    void seuleLaRcEstObligatoireEtPjEstDefenseEtRecours() {
        var ref = SynchronisationCatalogue.referentielCorrige(lecteur);
        assertThat(ref.garanties()).filteredOn(ReferentielCatalogue.Garantie::obligatoire)
                .extracting(ReferentielCatalogue.Garantie::code).containsExactly("RC");
        assertThat(ref.garanties()).filteredOn(g -> g.code().equals("PJ"))
                .singleElement().satisfies(g -> {
                    assertThat(g.libelle()).isEqualTo("Défense et recours");
                    assertThat(g.actif()).isTrue();
                });
    }
}
