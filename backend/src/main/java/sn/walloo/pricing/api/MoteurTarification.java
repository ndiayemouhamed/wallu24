package sn.walloo.pricing.api;

import java.util.List;

/**
 * Calcul de la prime d'une compagnie pour un véhicule, des garanties et une durée (PLAN §5).
 *
 * <p>Le moteur ne connaît pas le catalogue : l'appelant ne lui passe que les garanties
 * accordées par la compagnie. Une garantie sans barème ni règle pour la catégorie est
 * {@code NON_DISPONIBLE} (T2). Montants en FCFA entiers.
 */
public interface MoteurTarification {

    /**
     * @param engin         catégorie 5 seulement (moto ou triporteur) ; null ailleurs
     * @param cylindreeCm3  catégorie 5 seulement : la RC moto se tarifie par tranche de cylindrée
     */
    record Vehicule(String categorie, Energie energie, int puissanceCv, boolean remorque,
                    long valeurNeuve, long valeurDeclaree, Engin engin, Integer cylindreeCm3) {

        /** Véhicule à 4 roues : sans engin ni cylindrée. */
        public Vehicule(String categorie, Energie energie, int puissanceCv, boolean remorque,
                        long valeurNeuve, long valeurDeclaree) {
            this(categorie, energie, puissanceCv, remorque, valeurNeuve, valeurDeclaree, null, null);
        }
    }

    /** Catégorie des motos, scooters et triporteurs (barème RC par cylindrée). */
    String CATEGORIE_MOTO = "CAT5";

    enum Statut { CALCULEE, NON_DISPONIBLE }

    /** @param montant présent si et seulement si {@code statut == CALCULEE} */
    record Ligne(String garantie, Statut statut, Long montant) {}

    record Frais(String code, String libelle, long montant) {}

    record Resultat(List<Ligne> lignes, long totalGaranties, List<Frais> frais, long totalFrais, long total) {}

    /**
     * @param garanties codes génériques (RC, VOL…), dans l'ordre voulu pour les lignes
     * @param dureeMois 1 à 12 ; prime = prime annuelle × mois / 12 (T1)
     */
    default Resultat calculer(String compagnie, Vehicule vehicule, List<String> garanties, int dureeMois) {
        return calculer(compagnie, vehicule, garanties, Duree.enMois(dureeMois));
    }

    /**
     * @param garanties codes génériques (RC, VOL…), dans l'ordre voulu pour les lignes
     * @param duree     prime = annuelle × mois / 12 + annuelle × jours / 365 (T1, prorata des jours)
     */
    Resultat calculer(String compagnie, Vehicule vehicule, List<String> garanties, Duree duree);
}
