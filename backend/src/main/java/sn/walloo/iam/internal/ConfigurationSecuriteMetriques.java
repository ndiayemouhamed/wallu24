package sn.walloo.iam.internal;

import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Métriques pour la supervision ({@code /actuator/prometheus}) : authentification HTTP Basic de
 * l'utilisateur {@code prometheus}, mot de passe {@code walloo.metriques.mot-de-passe}. Sans mot de
 * passe, l'accès est refusé à tous. Chaîne propre, placée avant la chaîne JWT de l'API.
 */
@Configuration(proxyBeanMethods = false)
class ConfigurationSecuriteMetriques {

    static final String UTILISATEUR = "prometheus";

    @Bean
    @Order(1)
    SecurityFilterChain chaineMetriques(HttpSecurity http,
            @Value("${walloo.metriques.mot-de-passe:}") String motDePasse) throws Exception {
        http.securityMatcher("/actuator/prometheus")
                .csrf(c -> c.disable())
                .formLogin(f -> f.disable())
                .logout(l -> l.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(withDefaults());
        if (motDePasse == null || motDePasse.isBlank()) {
            http.authorizeHttpRequests(a -> a.anyRequest().denyAll());
        } else {
            var utilisateurs = new InMemoryUserDetailsManager(User.withUsername(UTILISATEUR)
                    .password("{noop}" + motDePasse).roles("METRIQUES").build());
            http.authenticationManager(new ProviderManager(new DaoAuthenticationProvider(utilisateurs)))
                    .authorizeHttpRequests(a -> a.anyRequest().hasRole("METRIQUES"));
        }
        return http.build();
    }
}
