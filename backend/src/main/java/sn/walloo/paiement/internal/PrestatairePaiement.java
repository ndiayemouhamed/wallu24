package sn.walloo.paiement.internal;

import java.util.UUID;
import sn.walloo.paiement.internal.MessagesPaiement.Moyen;

/**
 * Interface unique vers les prestataires (L2-T4). Le simulateur l'implémente en attendant les
 * comptes marchands ; Wave, Orange Money, Free Money et la carte suivront (L2-T9), un par drapeau.
 */
interface PrestatairePaiement {

    /** @param urlPaiement page de paiement (carte), sinon {@code null} : le client valide sur son téléphone */
    record Lancement(String urlPaiement) {}

    Lancement lancer(UUID paiementId, Moyen moyen, long montant, String telephone);

    boolean simulateur();

    /** Secret partagé avec le prestataire pour la signature HMAC-SHA256 de ses notifications. */
    byte[] secretNotifications(Moyen moyen);
}
