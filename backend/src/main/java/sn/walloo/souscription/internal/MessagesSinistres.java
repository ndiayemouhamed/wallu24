package sn.walloo.souscription.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;

/** Corps de /contrats/{id}/sinistres et /sinistres (schémas Sinistre* de api/openapi.yaml). */
final class MessagesSinistres {

    private MessagesSinistres() {}

    static final String TELEPHONE = "^[0-9+ ]{7,20}$";

    enum TypeSinistre { ACCIDENT, VOL, BRIS_DE_GLACE, INCENDIE, VANDALISME, AUTRE }

    enum Constat { AMIABLE, POLICE, GENDARMERIE, AUCUN }

    enum ZoneDegat { AVANT, ARRIERE, GAUCHE, DROITE, VITRES, DESSOUS, INCONNUE }

    enum StatutSinistre { ENVOYEE }

    /** Conducteur autre que l'assuré. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Conducteur(
            @NotBlank @Size(max = 100) String nom,
            @NotBlank @Pattern(regexp = TELEPHONE, message = "numéro de téléphone invalide") String telephone,
            @Size(max = 30) String numeroPermis) {}

    /** L'autre véhicule. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Tiers(
            @NotBlank @Pattern(regexp = "^[A-Z0-9][A-Z0-9 -]{1,29}$", message = "majuscules, chiffres, espaces et tirets, 2 à 30 caractères")
            String immatriculation,
            @Size(max = 100) String assureur,
            @Size(max = 100) String conducteur,
            @Pattern(regexp = TELEPHONE, message = "numéro de téléphone invalide") String telephone) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Temoin(
            @NotBlank @Size(max = 100) String nom,
            @Pattern(regexp = TELEPHONE, message = "numéro de téléphone invalide") String telephone) {}

    record SinistreDemande(
            @NotNull TypeSinistre type,
            @NotNull LocalDate date,
            @NotNull @Pattern(regexp = "^([01][0-9]|2[0-3]):[0-5][0-9]$", message = "format HH:MM") String heure,
            @NotBlank @Size(min = 2, max = 200) String lieu,
            @Valid Conducteur conducteur,
            @Valid Tiers tiers,
            @NotNull Boolean blesses,
            @NotNull Constat constat,
            @Size(max = 3) List<@Valid @NotNull Temoin> temoins,
            @Size(max = 7) List<@NotNull ZoneDegat> zones,
            @Size(max = 1000) String circonstances) {}

    record ContratSinistre(UUID id, String numero, Compagnie compagnie, String immatriculation) {}

    record Sinistre(
            UUID id, String numero, StatutSinistre statut, ContratSinistre contrat, TypeSinistre type, LocalDate date, String heure,
            String lieu,
            @JsonInclude(JsonInclude.Include.ALWAYS) Conducteur conducteur,
            @JsonInclude(JsonInclude.Include.ALWAYS) Tiers tiers,
            boolean blesses, Constat constat, List<Temoin> temoins, List<ZoneDegat> zones,
            @JsonInclude(JsonInclude.Include.ALWAYS) String circonstances,
            int photos, Instant declareLe) {}
}
