package sn.walloo.souscription.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import tools.jackson.databind.JsonNode;

/** Corps de /objets (schémas ObjetDemande, Objet et AssuranceObjet de api/openapi.yaml). */
final class MessagesObjets {

    private MessagesObjets() {}

    /** Véhicule ajouté ou modifié à la main (maquette V3 « ajouter un véhicule »). */
    record ObjetDemande(
            @NotBlank @Pattern(regexp = "^[A-Z0-9][A-Z0-9 -]{1,29}$", message = "majuscules, chiffres, espaces et tirets, 2 à 30 caractères")
            String immatriculation,
            @Size(max = 40) String marque,
            @Size(max = 40) String modele,
            @NotNull @Min(1950) Integer annee,
            @NotNull @Min(value = 1, message = "doit être au moins 1 CV") @Max(999) Integer puissanceFiscaleCv,
            LocalDate finVisiteTechnique) {}

    /** Contrat en cours ou programmé du véhicule. */
    record AssuranceObjet(UUID contratId, String numero, Compagnie compagnie, List<String> garanties, LocalDate dateDebut,
                          LocalDate dateFin, boolean attestationDisponible) {}

    record Objet(
            UUID id, String immatriculation,
            @JsonInclude(JsonInclude.Include.ALWAYS) String marque,
            @JsonInclude(JsonInclude.Include.ALWAYS) String modele,
            int annee, int puissanceFiscaleCv,
            @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate finVisiteTechnique,
            @JsonInclude(JsonInclude.Include.ALWAYS) JsonNode vehicule,
            @JsonInclude(JsonInclude.Include.ALWAYS) AssuranceObjet assurance,
            boolean carteGrise, Instant creeLe) {}
}
