package sn.walloo.catalogue.internal;

import java.util.List;

/**
 * Catalogue tel que lu dans {@code docs/catalogue/} : référentiel générique et offre des compagnies.
 * Immuable ; les corrections produisent une copie. Les doublons et références inconnues sont
 * gardés tels quels pour que {@link ControleCatalogue} les signale.
 */
record ReferentielCatalogue(
        List<Compagnie> compagnies,
        List<Branche> branches,
        List<SousBranche> sousBranches,
        List<Garantie> garanties,
        List<ProduitBranche> produitsBranche,
        List<ProduitSousBranche> produitsSousBranche,
        List<GarantieCompagnie> garantiesCompagnies) {

    record Compagnie(String code, int sourceId, String nom, String adresse, String contactNom, String telephone,
                     String email, String registreCommerce) {}

    record Branche(int id, int code, String type, String libelle, String description, String slogan, boolean actif) {}

    /** @param titreApplication titre court dans l'application mobile (ex. « Automobile »), facultatif */
    record SousBranche(int id, int code, String categorie, int brancheId, String libelle, String description,
                       String slogan, boolean actif, String titreApplication, String sousTitreApplication) {}

    record Garantie(String code, int sourceId, int brancheId, String libelle, String description, boolean actif) {
        /** La RC est obligatoire en Auto (S5). */
        boolean obligatoire() {
            return "RC".equals(code);
        }
    }

    record ProduitBranche(String code, String compagnie, int brancheId, String libelle, String description,
                          String slogan, boolean actif) {}

    record ProduitSousBranche(String code, String compagnie, String categorie, String libelle, String description,
                              String slogan, boolean actif) {

        ProduitSousBranche avecCategorie(String nouvelle) {
            return new ProduitSousBranche(code, compagnie, nouvelle, libelle, description, slogan, actif);
        }
    }

    record GarantieCompagnie(String code, String compagnie, String garantie, String libelle, String description,
                             String slogan, boolean actif) {}

    ReferentielCatalogue {
        compagnies = List.copyOf(compagnies);
        branches = List.copyOf(branches);
        sousBranches = List.copyOf(sousBranches);
        garanties = List.copyOf(garanties);
        produitsBranche = List.copyOf(produitsBranche);
        produitsSousBranche = List.copyOf(produitsSousBranche);
        garantiesCompagnies = List.copyOf(garantiesCompagnies);
    }

    ReferentielCatalogue avecProduitsSousBranche(List<ProduitSousBranche> liste) {
        return new ReferentielCatalogue(compagnies, branches, sousBranches, garanties, produitsBranche, liste,
                garantiesCompagnies);
    }
}
