package sn.walloo.paiement.internal;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import sn.walloo.paiement.internal.MessagesPaiement.Moyen;

/**
 * Prestataire simulé (P29) : rien n'est débité. Le client choisit l'issue avec
 * {@code POST /simulateur/paiements/{id}/{issue}}, qui produit la même notification signée qu'un
 * vrai prestataire. Secret : {@code walloo.paiement.secret-simulateur}, sinon tiré au démarrage.
 */
@Component
@ConditionalOnProperty(name = "walloo.paiement.mode", havingValue = "simulateur", matchIfMissing = true)
class SimulateurPaiement implements PrestatairePaiement {

    private final byte[] secret;

    SimulateurPaiement(@Value("${walloo.paiement.secret-simulateur:}") String secret) {
        if (secret == null || secret.isBlank()) {
            this.secret = new byte[32];
            new SecureRandom().nextBytes(this.secret);
        } else {
            this.secret = secret.getBytes(StandardCharsets.UTF_8);
        }
    }

    @Override
    public Lancement lancer(UUID paiementId, Moyen moyen, long montant, String telephone) {
        return new Lancement(null);
    }

    @Override
    public boolean simulateur() {
        return true;
    }

    @Override
    public byte[] secretNotifications(Moyen moyen) {
        return secret.clone();
    }
}
