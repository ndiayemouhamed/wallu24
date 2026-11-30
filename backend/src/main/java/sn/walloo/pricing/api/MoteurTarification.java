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

    record Vehicule(String categorie, Energie energie, int puissanceCv, boolean remorque,
                    long valeurNeuve, long valeurDeclaree) {}

    enum Statut { CALCULEE, NON_DISPONIBLE }

    /** @param montant présent si et seulement si {@code statut == CALCULEE} */
    record Ligne(String garantie, Statut statut, Long montant) {}

    record Frais(String code, String libelle, long montant) {}

    record Resultat(List<Ligne> lignes, long totalGaranties, List<Frais> frais, long totalFrais, long total) {}

    /**
     * @param garanties codes génériques (RC, VOL…), dans l'ordre voulu pour les lignes
     * @param dureeMois 1 à 12 ; prime = prime annuelle × mois / 12 (T1)
     */
    Resultat calculer(String compagnie, Vehicule vehicule, List<String> garanties, int dureeMois);
}
