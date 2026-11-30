package sn.walloo.common.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.EnvoiCode;

/**
 * Mode démonstration (questions-ouvertes I6) : rien n'est envoyé, le code est rendu dans la réponse
 * de l'API et affiché par l'application. N'importe qui peut alors créer un compte avec n'importe
 * quel numéro : à n'utiliser que pendant les essais, jamais à l'ouverture au public.
 */
@Component
@ConditionalOnProperty(name = "walloo.codes.canal", havingValue = "demo")
class EnvoiCodeDemo implements EnvoiCode {

    private static final Logger LOG = LoggerFactory.getLogger(EnvoiCodeDemo.class);

    EnvoiCodeDemo() {
        LOG.warn("Codes d'inscription en mode DÉMONSTRATION : le code est renvoyé au client sans vérifier le téléphone.");
    }

    @Override
    public Envoi envoyer(String telephone, String email, String code) {
        return new Envoi(Canal.DEMO, EnvoiCode.masquerTelephone(telephone));
    }
}
