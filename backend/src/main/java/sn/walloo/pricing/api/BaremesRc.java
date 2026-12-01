package sn.walloo.pricing.api;

import java.util.OptionalInt;

/** Prime annuelle de la RC Auto selon les barèmes des compagnies (T8). */
public interface BaremesRc {

    /** Puissance au-delà de laquelle le tarif de cette puissance s'applique (T4). */
    int PUISSANCE_MAX_BAREME = 50;

    /**
     * Prime annuelle en FCFA, ou vide si la compagnie n'a pas de barème pour cette catégorie.
     * Au-delà de {@value #PUISSANCE_MAX_BAREME} CV, le tarif de {@value #PUISSANCE_MAX_BAREME} CV s'applique (T4).
     *
     * @throws IllegalArgumentException si la puissance est inférieure à 1 (validée en amont)
     */
    OptionalInt primeAnnuelle(String compagnie, String categorie, Energie energie, int puissanceCv, boolean remorque);

    /** Au moins une compagnie a-t-elle un barème pour cette catégorie (T3) ? */
    boolean categorieCouverte(String categorie);

    /** La compagnie a-t-elle un barème pour cette catégorie (activation d'un produit, BO-T2) ? */
    boolean compagnieCouvre(String compagnie, String categorie);
}
