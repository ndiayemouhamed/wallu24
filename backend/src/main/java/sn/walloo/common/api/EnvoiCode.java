package sn.walloo.common.api;

/**
 * Envoi d'un code de vérification au client. Le canal dépend de la configuration
 * ({@code walloo.codes.canal}) : journal du serveur (défaut), e-mail pendant les essais ; WhatsApp
 * puis SMS en production (questions-ouvertes I4, I5).
 */
public interface EnvoiCode {

    /** {@code DEMO} : aucun envoi, le code est renvoyé dans la réponse (essais seulement, I6). */
    enum Canal { JOURNAL, EMAIL, SMS, WHATSAPP, DEMO }

    /** Où le code est parti : affiché au client, destination masquée (« k•••@gmail.com »). */
    record Envoi(Canal canal, String destination) {}

    /**
     * @param telephone numéro du client, au format E.164
     * @param email adresse du client, ou {@code null}
     * @param code code à 6 chiffres
     */
    Envoi envoyer(String telephone, String email, String code);

    /** {@code +221774120815} → {@code +221 77 ••• •• 15}. */
    static String masquerTelephone(String telephone) {
        if (telephone == null || telephone.length() < 8) {
            return "•••";
        }
        return telephone.startsWith("+221") && telephone.length() == 13
                ? "+221 " + telephone.substring(4, 6) + " ••• •• " + telephone.substring(11)
                : telephone.substring(0, 4) + " ••• " + telephone.substring(telephone.length() - 2);
    }

    /** {@code karim.sy@gmail.com} → {@code k•••@gmail.com}. */
    static String masquerEmail(String email) {
        var arobase = email.indexOf('@');
        return arobase <= 0 ? "•••" : email.charAt(0) + "•••" + email.substring(arobase);
    }
}
