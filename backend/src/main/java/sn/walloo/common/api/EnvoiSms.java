package sn.walloo.common.api;

/**
 * Envoi d'un SMS. Tant qu'aucun fournisseur n'est branché, l'implémentation par défaut écrit le
 * message dans le journal de l'application ({@code walloo.sms.type=journal}).
 */
public interface EnvoiSms {

    /** @param telephone numéro au format E.164 ; @param texte message court, sans donnée sensible autre que le code attendu */
    void envoyer(String telephone, String texte);
}
