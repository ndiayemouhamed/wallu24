package sn.walloo.simulation.api;

import java.time.LocalDate;
import java.util.List;

/**
 * Calcul de l'offre d'une compagnie, avec les mêmes règles que {@code POST /simulations/auto}
 * (contrôles et erreurs compris). Utilisé par la souscription pour figer un devis (P6).
 */
public interface SimulateurAuto {

    /** {@code cylindreeCm3} et {@code engin} (MOTO, TRIPORTEUR) : catégorie 5 seulement, sinon null. */
    record Vehicule(int categorie, String energie, int puissanceFiscaleCv, boolean remorque, int nombrePlaces,
                    long valeurNeuve, long valeurDeclaree, Integer cylindreeCm3, String engin) {}

    /** Durée : {@code dateFin} si non null (prorata des jours), sinon {@code dureeMois}. */
    record Demande(Vehicule vehicule, List<String> garanties, Integer dureeMois, LocalDate dateDebut, String compagnie,
                   LocalDate dateFin) {}

    /** {@code statut} : ACCORDEE, NON_ACCORDEE ou NON_DISPONIBLE ; {@code montant} seulement si ACCORDEE. */
    record LigneGarantie(String code, String libelle, String statut, Long montant) {}

    record LigneFrais(String code, String libelle, long montant) {}

    /** {@code dureeMois} et {@code dureeJours} : la durée retenue ; {@code dateFin} : dernier jour couvert. */
    record Offre(String compagnieCode, String compagnieNom, List<LigneGarantie> lignes, long totalGaranties,
                 List<LigneFrais> frais, long totalFrais, long total, boolean complete,
                 int dureeMois, int dureeJours, LocalDate dateFin) {}

    /** Lève {@code ErreurMetier} comme la simulation (catégorie, date de début, garanties, compagnie inconnue). */
    Offre calculer(Demande demande);
}
