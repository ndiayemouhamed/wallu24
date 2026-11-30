package sn.walloo.organisation.internal;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Corps des requêtes et réponses de /operateurs et /reseaux (schémas de api/openapi.yaml). */
final class MessagesOrganisation {

    static final String E164 = "^\\+[1-9][0-9]{7,14}$";
    static final String MESSAGE_E164 = "doit être au format international (+221...)";
    static final String URL = "^https?://[^\\s]+$";
    static final String MESSAGE_URL = "doit être une adresse web (http:// ou https://)";

    /** Groupe de validation : contraintes propres à la création (champs fixés une fois pour toutes). */
    interface Creation {}

    /** Groupe de validation : contraintes propres à la modification (statut, version). */
    interface Modification {}

    enum Statut { ACTIF, INACTIF }

    private MessagesOrganisation() {}

    /** OperateurSaisie ; statut et version ne sont lus qu'en modification (OperateurModification). */
    record OperateurSaisie(
            @NotBlank @Size(min = 2, max = 100) String nom,
            @NotBlank @Size(min = 2, max = 200) String adresse,
            @NotBlank @Size(min = 2, max = 100) String ville,
            @NotBlank @Pattern(regexp = "^[A-Z]{2}$", message = "doit être un code pays ISO à 2 lettres (SN)") String pays,
            @NotBlank @Pattern(regexp = E164, message = MESSAGE_E164) String telephone,
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 100) String contactNom,
            @NotBlank @Size(max = 100) String contactPrenom,
            @NotBlank @Pattern(regexp = E164, message = MESSAGE_E164) String contactTelephone,
            @NotBlank @Email @Size(max = 254) String contactEmail,
            @NotBlank @Size(max = 30) String ninea,
            @NotBlank @Size(max = 50) String registreCommerce,
            @Size(max = 200) @Pattern(regexp = URL, message = MESSAGE_URL) String siteWeb,
            @NotNull(groups = Modification.class) Statut statut,
            @NotNull(groups = Modification.class) @PositiveOrZero Integer version) {}

    /** ReseauCreation / ReseauModification : operateurId et code à la création, statut et version en modification. */
    record ReseauSaisie(
            @NotNull(groups = Creation.class) UUID operateurId,
            @NotBlank(groups = Creation.class)
            @Pattern(regexp = "^[A-Z0-9][A-Z0-9-]{1,29}$", groups = Creation.class,
                    message = "majuscules, chiffres et tirets, 2 à 30 caractères") String code,
            @NotBlank @Size(min = 2, max = 100) String nom,
            @NotBlank @Size(min = 2, max = 200) String adresse,
            @NotBlank @Size(min = 2, max = 100) String ville,
            @NotBlank @Pattern(regexp = "^[A-Z]{2}$", message = "doit être un code pays ISO à 2 lettres (SN)") String pays,
            @NotBlank @Pattern(regexp = E164, message = MESSAGE_E164) String telephone,
            @NotBlank @Email @Size(max = 254) String email,
            @Size(max = 200) @Pattern(regexp = URL, message = MESSAGE_URL) String siteWeb,
            @Size(max = 30) String ninea,
            @Size(max = 50) String registreCommerce,
            @NotNull @DecimalMin("0") @DecimalMax("100") @Digits(integer = 3, fraction = 2) BigDecimal tauxRemuneration,
            @NotNull(groups = Modification.class) Statut statut,
            @NotNull(groups = Modification.class) @PositiveOrZero Integer version) {}

    record Operateur(
            UUID id, String code, Statut statut, String logo,
            String nom, String adresse, String ville, String pays, String telephone, String email,
            String contactNom, String contactPrenom, String contactTelephone, String contactEmail,
            String ninea, String registreCommerce, String siteWeb,
            int version, Instant creeLe, Instant modifieLe) {}

    record Reseau(
            UUID id, UUID operateurId, String code, Statut statut, String logo,
            String nom, String adresse, String ville, String pays, String telephone, String email,
            String siteWeb, String ninea, String registreCommerce, BigDecimal tauxRemuneration,
            int version, Instant creeLe, Instant modifieLe) {}

    record Page<T>(int page, int taille, long totalElements, int totalPages, List<T> contenu) {
        static <T> Page<T> vide(int page, int taille) {
            return new Page<>(page, taille, 0, 0, List.of());
        }
    }

    /** {@code FraisOperation} : pourcentage de la prime nette (P1), 2 décimales au plus. */
    record TauxFraisOperation(
            @jakarta.validation.constraints.NotNull
            @jakarta.validation.constraints.DecimalMin("0") @jakarta.validation.constraints.DecimalMax("100")
            @jakarta.validation.constraints.Digits(integer = 3, fraction = 2) java.math.BigDecimal taux) {}
}
