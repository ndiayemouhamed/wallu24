package sn.walloo.organisation.api;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

/**
 * Frais d'opération (questions-ouvertes P1, P27) : pourcentage de la prime nette (total des
 * garanties, hors coût de police, taxes et FGA), payé par le client en plus de la prime TTC.
 */
public interface FraisOperation {

    /**
     * Taux applicable à une vente : celui de l'opérateur s'il en a fixé un, sinon le taux par
     * défaut de la plateforme. {@code operateurId} nul : vente sans code vendeur (P27).
     */
    BigDecimal tauxPour(UUID operateurId);

    /** Montant en FCFA, arrondi au franc le plus proche (HALF_UP, règle T6). 5 % de 79 078 = 3 954. */
    static long montant(long primeNette, BigDecimal taux) {
        if (primeNette < 0 || taux.signum() < 0 || taux.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new IllegalArgumentException("prime nette ou taux hors limites : " + primeNette + ", " + taux);
        }
        return BigDecimal.valueOf(primeNette).multiply(taux)
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValueExact();
    }
}
