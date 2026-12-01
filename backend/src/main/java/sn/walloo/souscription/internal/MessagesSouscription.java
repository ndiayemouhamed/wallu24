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
            @NotBlank @Pattern(regexp = "^[A-Z0-9][A-Z0-9 -]{1,29}$", message = "majuscules, chiffres, espaces et tirets, 2 à 30 caractères")
            String immatriculation,
            @NotNull @Min(1950) Integer annee) {}

    record DevisDemande(
            @NotNull @Valid VehiculeSouscription vehicule,
            @NotEmpty @Size(max = 20) List<@NotNull String> garanties,
            @NotNull @Min(1) @Max(12) Integer dureeMois,
            @NotNull LocalDate dateDebut,
            @NotBlank @Size(max = 20) String compagnie,
            @Size(max = 30) String codeVendeur) {}

    record Compagnie(String code, String nom) {}

    record FraisOperationDevis(BigDecimal taux, long montant) {}

    record ReseauVendeur(String code, String nom) {}

    record Devis(
            UUID id, StatutDevis statut, Compagnie compagnie, JsonNode vehicule, JsonNode lignes, int dureeMois,
            LocalDate dateDebut, LocalDate dateFin, long primeNette, JsonNode frais, long totalFrais, long primeTtc,
            FraisOperationDevis fraisOperation, long totalAPayer, Instant valideJusquA, List<TypePiece> piecesRequises,
            List<TypePiece> piecesDeposees, @JsonInclude(JsonInclude.Include.ALWAYS) ReseauVendeur reseau,
            @JsonInclude(JsonInclude.Include.ALWAYS) UUID contratId, Instant creeLe) {}

    enum StatutContrat { EN_ATTENTE_PAIEMENT, ACTIF, EXPIRE, ANNULE }

    record Assure(String prenom, String nom, String telephone) {}

    /** Paiement qui a activé le contrat. */
    record PaiementContrat(String moyen, Instant payeLe) {}

    record Contrat(
            UUID id, String numero, StatutContrat statut, Compagnie compagnie, JsonNode vehicule, JsonNode lignes,
            LocalDate dateDebut, LocalDate dateFin, long totalPaye, Assure assure,
            @JsonInclude(JsonInclude.Include.ALWAYS) ReseauVendeur reseau, boolean attestationDisponible, Instant creeLe,
            @JsonInclude(JsonInclude.Include.ALWAYS) PaiementContrat paiement,
            @JsonInclude(JsonInclude.Include.ALWAYS) Annulation annulation) {}

    /** Annulation par le back office (BO-T8). */
    record Annulation(Instant le, String motif) {}

    /** Pièce déposée, vue du back office (BO-T7). */
    record PieceDeposee(TypePiece type, String typeContenu, int taille, Instant deposeLe) {}

    record Page<T>(int page, int taille, long totalElements, int totalPages, List<T> contenu) {}
}
