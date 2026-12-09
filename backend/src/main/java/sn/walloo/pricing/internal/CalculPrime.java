package sn.walloo.pricing.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import sn.walloo.pricing.api.Duree;
import sn.walloo.pricing.api.MoteurTarification.Frais;
import sn.walloo.pricing.api.MoteurTarification.Vehicule;

/**
 * Calculs purs (sans base de données) : prime annuelle d'une garantie selon sa règle, prorata
 * de durée, taxes et frais. Montants en FCFA ; arrondi HALF_UP à l'entier, par garantie et par
 * frais, puis somme (T6).
 */
final class CalculPrime {

    private static final BigDecimal DOUZE = BigDecimal.valueOf(12);
    private static final int JOURS_AN = 365;
    private static final BigDecimal CENT = BigDecimal.valueOf(100);

    private CalculPrime() {}

    // ---------- Règles des garanties hors RC ----------

    sealed interface Regle permits PourcentValeur, Plages, CapitalPlafonne, MontantFixe {
        String categorie();

        String garantie();
    }

    enum Valeur { DECLAREE, NEUVE }

    /** taux × valeur du véhicule, borné par minimum / maximum s'ils existent (T7). */
    record PourcentValeur(String categorie, String garantie, Valeur valeur, BigDecimal taux, Long minimum, Long maximum)
            implements Regle {}

    /** Montant selon la plage de puissance fiscale (bornes incluses ; {@code a} nul = sans limite). */
    record Plages(String categorie, String garantie, List<Plage> plages) implements Regle {
        record Plage(int de, Integer a, long montant) {}
    }

    /** capital = min(plafond, part × valeur déclarée) ; prime = taux × capital (Avance sur recours). */
    record CapitalPlafonne(String categorie, String garantie, BigDecimal taux, long plafond, BigDecimal partValeurDeclaree)
            implements Regle {}

    record MontantFixe(String categorie, String garantie, long montant) implements Regle {}

    /** Prime annuelle non arrondie, ou vide si aucune plage ne couvre la puissance. */
    static Optional<BigDecimal> primeAnnuelle(Regle regle, Vehicule v) {
        return switch (regle) {
            case PourcentValeur p -> {
                var base = BigDecimal.valueOf(p.valeur() == Valeur.DECLAREE ? v.valeurDeclaree() : v.valeurNeuve());
                var prime = p.taux().multiply(base);
                if (p.minimum() != null) {
                    prime = prime.max(BigDecimal.valueOf(p.minimum()));
                }
                if (p.maximum() != null) {
                    prime = prime.min(BigDecimal.valueOf(p.maximum()));
                }
                yield Optional.of(prime);
            }
            case Plages p -> p.plages().stream()
                    .filter(pl -> v.puissanceCv() >= pl.de() && (pl.a() == null || v.puissanceCv() <= pl.a()))
                    .findFirst().map(pl -> BigDecimal.valueOf(pl.montant()));
            case CapitalPlafonne c -> {
                var capital = c.partValeurDeclaree().multiply(BigDecimal.valueOf(v.valeurDeclaree()))
                        .min(BigDecimal.valueOf(c.plafond()));
                yield Optional.of(c.taux().multiply(capital));
            }
            case MontantFixe m -> Optional.of(BigDecimal.valueOf(m.montant()));
        };
    }

    /** Prime pour la durée : annuelle × mois / 12, arrondie à l'entier (T1, T6). */
    static long prorata(BigDecimal annuelle, int mois) {
        if (mois < 1 || mois > 12) {
            throw new IllegalArgumentException("Durée hors 1 à 12 mois : " + mois);
        }
        return prorata(annuelle, Duree.enMois(mois));
    }

    /**
     * Prime pour la durée : annuelle × (mois / 12 + jours / 365), arrondie une seule fois à
     * l'entier (T1, T6 ; prorata des jours, décision du 09/12/2026). Sans jours, identique au
     * prorata au mois.
     */
    static long prorata(BigDecimal annuelle, Duree duree) {
        var parts = BigDecimal.valueOf((long) duree.mois() * JOURS_AN + (long) duree.jours() * 12);
        return annuelle.multiply(parts).divide(DOUZE.multiply(BigDecimal.valueOf(JOURS_AN)), 0, RoundingMode.HALF_UP).longValueExact();
    }

    // ---------- Taxes et frais (T5) ----------

    enum TypeFrais { TAUX, MONTANT }

    enum BaseFrais { RC, GARANTIES, CUMUL }

    /** @param tauxPourcent et {@code base} pour un TAUX ; {@code montant} pour un MONTANT */
    record ParametreFrais(String code, String libelle, TypeFrais type, BigDecimal tauxPourcent, BaseFrais base, Long montant) {}

    /**
     * Frais dans l'ordre donné. Base CUMUL = total des garanties + frais déjà calculés.
     * Ex. de la décomposition fournie : coût d'acte 15 000, taxe 10 % (CUMUL), FGA 2,5 % (RC).
     */
    static List<Frais> frais(List<ParametreFrais> parametres, long primeRc, long totalGaranties) {
        var resultat = new ArrayList<Frais>();
        long cumul = totalGaranties;
        for (var p : parametres) {
            long montant = switch (p.type()) {
                case MONTANT -> p.montant();
                case TAUX -> {
                    long base = switch (p.base()) {
                        case RC -> primeRc;
                        case GARANTIES -> totalGaranties;
                        case CUMUL -> cumul;
                    };
                    yield p.tauxPourcent().multiply(BigDecimal.valueOf(base)).divide(CENT, 0, RoundingMode.HALF_UP)
                            .longValueExact();
                }
            };
            resultat.add(new Frais(p.code(), p.libelle(), montant));
            cumul += montant;
        }
        return List.copyOf(resultat);
    }
}
