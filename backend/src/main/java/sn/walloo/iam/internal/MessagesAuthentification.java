package sn.walloo.iam.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** Corps des requêtes et réponses de /auth/* et /me (schémas de api/openapi.yaml). */
final class MessagesAuthentification {

    static final String E164 = "^\\+[1-9][0-9]{7,14}$";

    private MessagesAuthentification() {}

    /** {@code LoginRequete} : le champ {@code type} choisit l'identifiant (A4). */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
    @JsonSubTypes({
            @JsonSubTypes.Type(value = LoginTelephone.class, name = "TELEPHONE_PIN"),
            @JsonSubTypes.Type(value = LoginBackOffice.class, name = "LOGIN_MOT_DE_PASSE")})
    sealed interface LoginRequete permits LoginTelephone, LoginBackOffice {
        String appareil();
    }

    /** Mobile : téléphone + PIN de 6 à 12 chiffres (A1). */
    record LoginTelephone(
            @NotBlank @Pattern(regexp = E164, message = "doit être au format international (+221...)") String telephone,
            @NotBlank @Pattern(regexp = "^[0-9]{6,12}$", message = "doit contenir de 6 à 12 chiffres") String pin,
            @Size(max = 120) String appareil) implements LoginRequete {}

    /** Back office : login + mot de passe de 12 caractères minimum (A4). */
    record LoginBackOffice(
            @NotBlank @Size(min = 3, max = 64) String login,
            @NotBlank @Size(min = 12, max = 128) String motDePasse,
            @Size(max = 120) String appareil) implements LoginRequete {}

    record RefreshRequete(@NotBlank @Size(min = 32, max = 512) String refreshToken) {}

    record Jetons(String accessToken, String typeJeton, long expireDans, String refreshToken, long refreshExpireDans) {}

    record Moi(
            UUID id,
            UUID operateurId,
            @JsonInclude(JsonInclude.Include.NON_NULL) String telephone,
            String login,
            @JsonInclude(JsonInclude.Include.NON_NULL) String prenom,
            @JsonInclude(JsonInclude.Include.NON_NULL) String nom,
            List<String> profils,
            List<String> permissions) {}
}
