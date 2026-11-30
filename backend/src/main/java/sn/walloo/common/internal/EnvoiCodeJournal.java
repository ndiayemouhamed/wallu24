package sn.walloo.common.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.EnvoiCode;

/**
 * Aucun canal d'envoi branché : le code est écrit dans le journal (niveau WARN, pour être visible
 * pendant les essais). Ne convient pas à une ouverture au public.
 */
@Component
@ConditionalOnProperty(name = "walloo.codes.canal", havingValue = "journal", matchIfMissing = true)
class EnvoiCodeJournal implements EnvoiCode {

    private static final Logger LOG = LoggerFactory.getLogger(EnvoiCodeJournal.class);

    @Override
    public Envoi envoyer(String telephone, String email, String code) {
        LOG.warn("Code non envoyé (aucun canal configuré), destinataire {} : {}", telephone, code);
        return new Envoi(Canal.JOURNAL, EnvoiCode.masquerTelephone(telephone));
    }
}
