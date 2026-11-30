package sn.walloo.paiement.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.UUID;

/** Corps de /souscriptions/devis/{id}/paiements, /paiements/* et /moyens-paiement (api/openapi.yaml). */
final class MessagesPaiement {

    private MessagesPaiement() {}

    enum Moyen { WAVE, ORANGE_MONEY, FREE_MONEY, CARTE }

    enum Statut { EN_ATTENTE_CONFIRMATION, CONFIRME, ECHOUE, EXPIRE, REMBOURSE }

    record PaiementDemande(
            @NotNull Moyen moyen,
            @Pattern(regexp = "^\\+[1-9][0-9]{7,14}$", message = "doit être au format international (+221...)") String telephonePaiement) {}

    record Paiement(UUID id, UUID devisId, Statut statut, Moyen moyen, long montant,
                    @JsonInclude(JsonInclude.Include.NON_NULL) String telephonePaiement,
                    @JsonInclude(JsonInclude.Include.ALWAYS) String urlPaiement,
                    @JsonInclude(JsonInclude.Include.ALWAYS) UUID contratId,
                    boolean simulateur, Instant creeLe,
                    @JsonInclude(JsonInclude.Include.ALWAYS) Instant confirmeLe) {}

    /** Notification d'un prestataire (lue à la main depuis le corps brut, pour vérifier la signature d'abord). */
    record Notification(String reference, UUID paiementId, String statut, long montant) {}
}
