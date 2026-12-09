package sn.walloo.simulation.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;

/** Corps de POST /simulations/auto (schémas SimulationAutoRequete et SimulationAutoResultat). */
final class MessagesSimulation {

    private MessagesSimulation() {}

    /**
     * Les champs S6 sont acceptés mais n'entrent dans aucun calcul : ils ne sont pas lus, sauf, en
     * catégorie 5 (moto), la cylindrée (obligatoire) et l'engin (MOTO par défaut), qui fixent la RC.
     */
    record Vehicule(
            @NotNull @Min(1) @Max(5) Integer categorie,
            @NotNull Energie energie,
            @NotNull @Min(value = 1, message = "doit être au moins 1 CV") Integer puissanceFiscaleCv,
            @NotNull Boolean remorque,
            @NotNull @Min(1) @Max(100) Integer nombrePlaces,
            @NotNull @PositiveOrZero Long valeurNeuve,
            @NotNull @PositiveOrZero Long valeurDeclaree,
            @Min(value = 1, message = "doit être au moins 1 cm³") @Max(value = 5000, message = "doit être au plus 5000 cm³")
            Integer cylindreeCm3,
            Engin engin) {}

    /**
     * Durée : {@code dateFin} (au jour près, prorata des jours) ou, à défaut, {@code dureeMois}.
     * Si les deux sont présents, {@code dateFin} l'emporte.
     */
    record Requete(
            @NotNull @Valid Vehicule vehicule,
            @NotEmpty @Size(max = 20) List<@NotNull String> garanties,
            @Min(1) @Max(12) Integer dureeMois,
            @NotNull LocalDate dateDebut,
            @Size(max = 20) List<@NotNull String> compagnies,
            LocalDate dateFin) {}

    enum StatutLigne { ACCORDEE, NON_ACCORDEE, NON_DISPONIBLE }

    record GarantieRef(String code, String libelle) {}

    record Ligne(GarantieRef garantie, StatutLigne statut, @JsonInclude(JsonInclude.Include.NON_NULL) Long montant) {}

    record Frais(String code, String libelle, long montant) {}

    record CompagnieRef(String code, String nom) {}

    record Offre(CompagnieRef compagnie, List<Ligne> lignes, long totalPrimeGaranties, List<Frais> frais,
                 long totalFrais, long totalPrime, boolean complete) {}

    /** {@code dureeMois} : mois entiers ; {@code dureeJours} : jours au-delà (0 pour une durée en mois). */
    record Resultat(Instant calculeLe, LocalDate dateDebut, int dureeMois, String devise, List<Offre> offres,
                    LocalDate dateFin, int dureeJours) {}

    /** Prix le plus bas pour une puissance : responsabilité civile seule (obligatoire), 12 mois, taxes et frais compris. */
    record PrixMinimum(int puissanceFiscaleCv, long montant) {}

    /**
     * Catégorie de véhicule affichée par l'application (titre et sous-titre réglés au back office).
     * @param libelle nom officiel (back office, documents)
     */
    record Categorie(int numero, String categorie, String titre,
                     @JsonInclude(JsonInclude.Include.NON_NULL) String sousTitre, String libelle, boolean disponible) {}

    record PrixMinimums(int categorie, int dureeMois, String devise, List<PrixMinimum> prix) {}
}
