package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class HorlogeTest {

    private static final ZoneId DAKAR = ZoneId.of("Africa/Dakar");

    @Test
    void datesDansLeFuseauDeReference() {
        var horloge = Horloge.fixe(Instant.parse("2026-11-29T23:30:00Z"), DAKAR);

        assertThat(horloge.maintenant()).isEqualTo(Instant.parse("2026-11-29T23:30:00Z"));
        assertThat(horloge.aujourdhui()).isEqualTo(LocalDate.of(2026, 11, 29));
        assertThat(horloge.demain()).isEqualTo(LocalDate.of(2026, 11, 30));
        assertThat(horloge.fuseau()).isEqualTo(DAKAR);
    }

    @Test
    void leFuseauDecideDuJour() {
        // 23 h 30 UTC : encore le 29 à Dakar (UTC+0), déjà le 30 à Paris (UTC+1).
        var instant = Instant.parse("2026-11-29T23:30:00Z");
        assertThat(Horloge.fixe(instant, DAKAR).aujourdhui()).isEqualTo(LocalDate.of(2026, 11, 29));
        assertThat(Horloge.fixe(instant, ZoneId.of("Europe/Paris")).aujourdhui()).isEqualTo(LocalDate.of(2026, 11, 30));
    }

    @Test
    void finDAnnee() {
        var horloge = Horloge.fixe(Instant.parse("2026-12-31T12:00:00Z"), DAKAR);
        assertThat(horloge.demain()).isEqualTo(LocalDate.of(2027, 1, 1));
    }
}
