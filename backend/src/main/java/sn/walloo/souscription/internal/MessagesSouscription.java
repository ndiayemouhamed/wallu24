package sn.walloo.souscription.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/** Corps de /souscriptions/devis (schémas DevisDemande, VehiculeSouscription et Devis de api/openapi.yaml). */
final class MessagesSouscription {

    private MessagesSouscription() {}

    /**
     * Véhicule du client : plaque sénégalaise au nouveau format « AB 123 YZ » (série, 3 chiffres, 2 lettres) ou
     * à l'ancien « DK 1234 AB » (code de ville, 4 chiffres, 2 lettres), séparés par une espace ; ou, sans
     * plaque, numéro de châssis (VIN) de 17 caractères sans I, O ni Q.
     */
    static final String PLAQUE_OU_CHASSIS = "^([A-Z]{2} [0-9]{3,4} [A-Z]{2}|[A-HJ-NPR-Z0-9]{17})$";
    static final String MESSAGE_PLAQUE = "plaque au format AB 123 YZ ou DK 1234 AB, ou numéro de châssis de 17 caractères";

    enum StatutDevis { VALIDE, EXPIRE, PAYE }

    enum TypePiece { CARTE_GRISE_RECTO, CARTE_GRISE_VERSO, PIECE_IDENTITE_RECTO, PIECE_IDENTITE_VERSO }

    /** Champs de la simulation, plus l'identification du véhicule (M5). */
    record VehiculeSouscription(
            @NotNull @Min(1) @Max(5) Integer categorie,
            @NotBlank @Pattern(regexp = "ESSENCE|DIESEL|HYBRIDE_ESSENCE|HYBRIDE_DIESEL|ELECTRIQUE") String energie,
            @NotNull @Min(value = 1, message = "doit être au moins 1 CV") Integer puissanceFiscaleCv,
            @NotNull Boolean remorque,
            @NotNull @Min(1) @Max(100) Integer nombrePlaces,
            @NotNull @PositiveOrZero Long valeurNeuve,
            @NotNull @PositiveOrZero Long valeurDeclaree,
            @NotBlank @Pattern(regexp = MessagesSouscription.PLAQUE_OU_CHASSIS, message = MessagesSouscription.MESSAGE_PLAQUE)
            String immatriculation,
            @NotNull @Min(1950) Integer annee,
            /** Catégorie 5 (moto) : cylindrée obligatoire, engin MOTO par défaut ; usage facultatif, sans effet sur la prime. */
            @Min(value = 1, message = "doit être au moins 1 cm³") @Max(value = 5000, message = "doit être au plus 5000 cm³")
            Integer cylindreeCm3,
            @Pattern(regexp = "MOTO|TRIPORTEUR") String engin,
            @Pattern(regexp = "PERSONNEL|PROFESSIONNEL") String usage) {}

    record DevisDemande(
            @NotNull @Valid VehiculeSouscription vehicule,
            @NotEmpty @Size(max = 20) List<@NotNull String> garanties,
            /** Obligatoire sans {@code dateFin}. */
            @Min(1) @Max(12) Integer dureeMois,
            @NotNull LocalDate dateDebut,
            @NotBlank @Size(max = 20) String compagnie,
            @Size(max = 30) String codeVendeur,
            /** Dernier jour couvert, au jour près (prorata des jours) ; l'emporte sur {@code dureeMois}. */
            LocalDate dateFin) {}

    record Compagnie(String code, String nom) {}

    record FraisOperationDevis(BigDecimal taux, long montant) {}

    record ReseauVendeur(String code, String nom) {}

    record Devis(
            UUID id, StatutDevis statut, Compagnie compagnie, JsonNode vehicule, JsonNode lignes, int dureeMois,
            /** Jours au-delà des mois entiers (0 pour une durée en mois). */
            int dureeJours,
            LocalDate dateDebut, LocalDate dateFin, long primeNette, JsonNode frais, long totalFrais, long primeTtc,
            FraisOperationDevis fraisOperation, long totalAPayer, Instant valideJusquA, List<TypePiece> piecesRequises,
            List<TypePiece> piecesDeposees, @JsonInclude(JsonInclude.Include.ALWAYS) ReseauVendeur reseau,
            @JsonInclude(JsonInclude.Include.ALWAYS) UUID contratId, Instant creeLe,
            /** Code promo appliqué aux frais d'opération ; null sans code. */
            @JsonInclude(JsonInclude.Include.ALWAYS) RemiseDevis remise) {}

    record RemiseDevis(String code, int pourcentage, long montant) {}

    enum StatutContrat { EN_ATTENTE_PAIEMENT, ACTIF, EXPIRE, ANNULE }

    record Assure(String prenom, String nom, String telephone) {}

    /** Paiement qui a activé le contrat. */
    record PaiementContrat(String moyen, Instant payeLe) {}

    record Contrat(
            UUID id, String numero, StatutContrat statut, Compagnie compagnie, JsonNode vehicule, JsonNode lignes,
            LocalDate dateDebut, LocalDate dateFin, long totalPaye, Assure assure,
            @JsonInclude(JsonInclude.Include.ALWAYS) ReseauVendeur reseau, boolean attestationDisponible, Instant creeLe,
            @JsonInclude(JsonInclude.Include.ALWAYS) PaiementContrat paiement, long primeTtc, long fraisOperation,
            @JsonInclude(JsonInclude.Include.ALWAYS) Annulation annulation,
            /** Compte du client supprimé : contrat archivé, visible au back office seulement. */
            @JsonInclude(JsonInclude.Include.NON_NULL) Instant archiveLe) {}

    /** Chiffres de la période pour le back office (contrats payés : actifs ou expirés). */
    record SyntheseContrats(long actifs, long primesTtc, long fraisOperation, long enAttentePaiement) {}

    record PageContrats(int page, int taille, long totalElements, int totalPages, List<Contrat> contenu,
                        @JsonInclude(JsonInclude.Include.ALWAYS) SyntheseContrats synthese) {}

    /** Annulation par le back office (BO-T8). */
    record Annulation(Instant le, String motif) {}

    /** Pièce déposée, vue du back office (BO-T7). */
    record PieceDeposee(TypePiece type, String typeContenu, int taille, Instant deposeLe) {}

    record Page<T>(int page, int taille, long totalElements, int totalPages, List<T> contenu) {}
}
