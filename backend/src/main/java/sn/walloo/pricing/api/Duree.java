package sn.walloo.pricing.api;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Durée d'une garantie : mois entiers, plus des jours au-delà du dernier mois entier.
 * Prime = annuelle × mois / 12 + annuelle × jours / 365 (prorata des jours, décision du 09/12/2026).
 *
 * <p>Une garantie de {@code mois} mois commençant le jour D se termine la veille du même jour,
 * {@code mois} mois plus tard ; les jours s'ajoutent après cette date.
 */
public record Duree(int mois, int jours) {

    public static final int MOIS_MAX = 12;

    public Duree {
        if (mois < 0 || jours < 0 || mois > MOIS_MAX || (mois == MOIS_MAX && jours > 0) || (mois == 0 && jours == 0)) {
            throw new IllegalArgumentException("Durée invalide : " + mois + " mois et " + jours + " jours");
        }
    }

    public static Duree enMois(int mois) {
        return new Duree(mois, 0);
    }

    /** Dernier jour couvert pour une garantie de {@code mois} mois entiers commençant le jour {@code debut}. */
    public static LocalDate finApresMois(LocalDate debut, int mois) {
        return debut.plusMonths(mois).minusDays(1);
    }

    /**
     * Découpe la période du {@code debut} au {@code fin} inclus en mois entiers puis jours restants.
     * Lève {@link IllegalArgumentException} si la fin précède le début ou dépasse 12 mois.
     */
    public static Duree entre(LocalDate debut, LocalDate fin) {
        if (fin.isBefore(debut) || fin.isAfter(finApresMois(debut, MOIS_MAX))) {
            throw new IllegalArgumentException("Fin hors période : " + debut + " → " + fin);
        }
        int mois = 0;
        while (mois < MOIS_MAX && !finApresMois(debut, mois + 1).isAfter(fin)) {
            mois++;
        }
        var jours = (int) ChronoUnit.DAYS.between(finApresMois(debut, mois), fin);
        return new Duree(mois, jours);
    }

    /** Dernier jour couvert. */
    public LocalDate fin(LocalDate debut) {
        return finApresMois(debut, mois).plusDays(jours);
    }
}
