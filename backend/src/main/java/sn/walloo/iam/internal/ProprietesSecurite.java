package sn.walloo.iam.internal;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Paramètres de {@code walloo.securite} (application.yml) : jetons (A5), verrouillage (A2). */
@ConfigurationProperties("walloo.securite")
record ProprietesSecurite(
        Jwt jwt,
        Duration dureeAccessToken,
        Duration dureeRefreshToken,
        int echecsAvantBlocage,
        Duration dureeBlocage,
        AdministrateurInitial administrateurInitial) {

    /** @param secret clé HS256 ; vide = clé aléatoire à chaque démarrage */
    record Jwt(String secret, String emetteur) {}

    /** Premier compte ADMIN_PLATEFORME ; ignoré si l'un des deux champs est vide. */
    record AdministrateurInitial(String login, String motDePasse) {
        boolean renseigne() {
            return login != null && !login.isBlank() && motDePasse != null && !motDePasse.isBlank();
        }
    }
}
