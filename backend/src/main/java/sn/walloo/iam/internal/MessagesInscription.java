package sn.walloo.iam.internal;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/** Corps des requêtes et réponses de /inscriptions (schémas de api/openapi.yaml). */
final class MessagesInscription {

    private MessagesInscription() {}

    enum TypeClient { PARTICULIER, PROFESSIONNEL }

    enum Civilite { MONSIEUR, MADAME }

    record InscriptionRequete(
            @NotNull TypeClient type,
            @NotNull Civilite civilite,
            @NotBlank @Size(max = 80) String nom,
            @NotBlank @Size(max = 80) String prenom,
            @NotBlank @Pattern(regexp = MessagesAuthentification.E164, message = "doit être au format international (+221...)")
            String telephone,
            @Email @Size(max = 254) String email) {}

    /** {@code canal} et {@code destination} : où le code est parti, pour l'écran « Code reçu » (I5). */
    record Inscription(UUID id, String telephone, String canal, String destination, long expireDans, long renvoiDans,
                       int renvoisRestants,
                       @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                       String codeDemo) {}

    record CodeSmsRequete(@NotBlank @Pattern(regexp = "^[0-9]{6}$", message = "doit contenir 6 chiffres") String code) {}

    record FinalisationRequete(
            @NotBlank @Pattern(regexp = "^[0-9]{6}$", message = "doit contenir 6 chiffres") String pin,
            @Size(max = 120) String appareil) {}
}
