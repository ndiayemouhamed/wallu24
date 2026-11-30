package sn.walloo.common.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.EnvoiSms;

/**
 * Pas de fournisseur SMS : le message est écrit dans le journal (niveau WARN, pour être visible en
 * production pendant les essais). À remplacer par un fournisseur réel avant l'ouverture au public.
 */
@Component
@ConditionalOnProperty(name = "walloo.sms.type", havingValue = "journal", matchIfMissing = true)
class EnvoiSmsJournal implements EnvoiSms {

    private static final Logger LOG = LoggerFactory.getLogger(EnvoiSmsJournal.class);

    @Override
    public void envoyer(String telephone, String texte) {
        LOG.warn("SMS non envoyé (aucun fournisseur), destinataire {} : {}", telephone, texte);
    }
}
