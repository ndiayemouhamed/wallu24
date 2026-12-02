package sn.walloo.iam.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.UUID;

/** Corps de /me/code-secret, /me/appareils et /me/suppression (schémas de api/openapi.yaml). */
final class MessagesCompte {

    private static final String PIN = "^[0-9]{6}$";
    private static final String MESSAGE_PIN = "doit contenir 6 chiffres";

    private MessagesCompte() {}

    record ChangementCodeSecret(
            @NotBlank @Pattern(regexp = PIN, message = MESSAGE_PIN) String pinActuel,
            @NotBlank @Pattern(regexp = PIN, message = MESSAGE_PIN) String nouveauPin) {}

    record ConfirmationCodeSecret(@NotBlank @Pattern(regexp = PIN, message = MESSAGE_PIN) String pin) {}

    record AppareilConnecte(
            UUID id,
            @JsonInclude(JsonInclude.Include.NON_NULL) String appareil,
            Instant connecteLe,
            Instant derniereActivite,
            boolean actuel) {}

    record Deconnexions(int appareilsDeconnectes) {}
}
