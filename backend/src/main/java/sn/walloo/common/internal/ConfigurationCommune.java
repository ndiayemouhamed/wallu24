package sn.walloo.common.internal;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.Horloge;

@Configuration(proxyBeanMethods = false)
class ConfigurationCommune {

    /** Pour fixer le temps dans un test : déclarer un bean {@code @Primary Clock} ({@code Clock.fixed}). */
    @Bean
    Clock clock(@Value("${walloo.fuseau-horaire:Africa/Dakar}") String fuseau) {
        return Clock.system(ZoneId.of(fuseau));
    }

    @Bean
    Horloge horloge(Clock clock) {
        return new Horloge(clock);
    }

    @Bean
    ChargeurJsonc chargeurJsonc() {
        return new ChargeurJsonc();
    }
}
