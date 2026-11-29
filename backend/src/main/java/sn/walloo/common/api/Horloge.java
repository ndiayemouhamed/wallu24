package sn.walloo.common.api;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Objects;

/**
 * Seule source de l'heure dans le code métier (jamais {@code Instant.now()} ni
 * {@code LocalDate.now()} en direct), pour pouvoir fixer le temps dans les tests.
 *
 * <p>Les dates métier (« aujourd'hui », « demain ») sont calculées dans le fuseau de
 * référence, {@code Africa/Dakar} par défaut (propriété {@code walloo.fuseau-horaire},
 * questions-ouvertes T9). Les instants sont stockés en UTC.
 */
public final class Horloge {

    private final Clock clock;

    public Horloge(Clock clock) {
        this.clock = Objects.requireNonNull(clock, "clock");
    }

    /** Horloge arrêtée, pour les tests. */
    public static Horloge fixe(Instant instant, ZoneId fuseau) {
        return new Horloge(Clock.fixed(instant, fuseau));
    }

    public Instant maintenant() {
        return clock.instant();
    }

    public ZoneId fuseau() {
        return clock.getZone();
    }

    /** Date du jour dans le fuseau de référence. */
    public LocalDate aujourdhui() {
        return LocalDate.now(clock);
    }

    /** Lendemain dans le fuseau de référence (date de début minimale d'une garantie). */
    public LocalDate demain() {
        return aujourdhui().plusDays(1);
    }

    public ZonedDateTime maintenantLocal() {
        return ZonedDateTime.now(clock);
    }
}
