package sn.walloo.iam.internal;

import java.util.UUID;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Sécurité HTTP : API sans session, access token JWT (HS256) en en-tête {@code Authorization: Bearer}.
 *
 * <p>Routes publiques : authentification, santé, catalogue en lecture et simulation (S1).
 * Tout le reste exige un jeton valide. Les refus 401 et 403 sont rendus au format
 * Problem Details avec un {@code code}, comme les autres erreurs ({@link ReponsesErreurSecurite}).
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ProprietesSecurite.class)
class ConfigurationSecurite {

    private static final Logger LOG = LoggerFactory.getLogger(ConfigurationSecurite.class);
    static final int TAILLE_MIN_CLE = 32;

    @Bean
    SecurityFilterChain chaineDeSecurite(HttpSecurity http, ReponsesErreurSecurite erreurs, CompteJdbc comptes) throws Exception {
        http.csrf(c -> c.disable())
                .httpBasic(b -> b.disable())
                .formLogin(f -> f.disable())
                .logout(l -> l.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, "/auth/login", "/auth/refresh", "/auth/logout").permitAll()
                        .requestMatchers(HttpMethod.POST, "/inscriptions", "/inscriptions/*/renvoi",
                                "/inscriptions/*/verification", "/inscriptions/*/finalisation").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers(HttpMethod.GET, "/branches", "/branches/**", "/compagnies").permitAll()
                        .requestMatchers(HttpMethod.POST, "/simulations/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/simulations/auto/prix-minimum", "/simulations/auto/categories").permitAll()
                        // Prestataires de paiement : authentifiés par la signature HMAC du corps (L2-T4).
                        .requestMatchers(HttpMethod.POST, "/paiements/notifications/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/moyens-paiement").permitAll()
                        // Journal des parcours : envoyé aussi par un visiteur non connecté.
                        .requestMatchers(HttpMethod.POST, "/evenements").permitAll()
                        // Promotions de l'accueil (BO-T11), visibles avant connexion.
                        .requestMatchers(HttpMethod.GET, "/promotions", "/promotions/*/image", "/assistance").permitAll()
                        // Configuration de l'application (feature flags, mise à jour), lue avant connexion.
                        .requestMatchers(HttpMethod.GET, "/application/configuration", "/application/telechargement/*").permitAll()
                        .requestMatchers("/error").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(o -> o
                        // Un compte désactivé ou bloqué (BO-T9, BO-T10) perd l'accès dès la requête suivante.
                        .jwt(j -> j.jwtAuthenticationConverter(jeton -> {
                            UUID id;
                            try {
                                id = UUID.fromString(jeton.getSubject());
                            } catch (IllegalArgumentException | NullPointerException e) {
                                throw new org.springframework.security.authentication.BadCredentialsException("Sujet du jeton invalide");
                            }
                            if (comptes.parId(id).filter(c -> c.statut() == CompteJdbc.Statut.ACTIF).isEmpty()) {
                                throw new org.springframework.security.authentication.DisabledException("Compte inactif");
                            }
                            // Avec une liste de droits (même vide), le jeton est marqué authentifié ; les droits sont relus en base.
                            return new org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken(jeton, java.util.List.of());
                        }))
                        .authenticationEntryPoint(erreurs)
                        .accessDeniedHandler(erreurs))
                .exceptionHandling(e -> e.authenticationEntryPoint(erreurs).accessDeniedHandler(erreurs));
        return http.build();
    }

    @Bean
    SecretKey cleSignatureJwt(ProprietesSecurite proprietes) {
        var secret = proprietes.jwt().secret();
        byte[] octets;
        if (secret == null || secret.isBlank()) {
            LOG.warn("walloo.securite.jwt.secret (WALLOO_JWT_SECRET) non défini : clé aléatoire, "
                    + "les sessions ne survivront pas à un redémarrage. À définir hors poste de développement.");
            octets = new byte[TAILLE_MIN_CLE * 2];
            new SecureRandom().nextBytes(octets);
        } else {
            octets = secret.getBytes(StandardCharsets.UTF_8);
            if (octets.length < TAILLE_MIN_CLE) {
                throw new IllegalStateException("walloo.securite.jwt.secret doit faire au moins "
                        + TAILLE_MIN_CLE + " octets (HS256)");
            }
        }
        return new SecretKeySpec(octets, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey cle) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(cle));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey cle, ProprietesSecurite proprietes) {
        var decodeur = NimbusJwtDecoder.withSecretKey(cle).macAlgorithm(MacAlgorithm.HS256).build();
        decodeur.setJwtValidator(JwtValidators.createDefaultWithIssuer(proprietes.jwt().emetteur()));
        return decodeur;
    }

    /** Argon2id (A1), paramètres recommandés par Spring Security. */
    @Bean
    PasswordEncoder encodeurSecrets() {
        return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }
}
