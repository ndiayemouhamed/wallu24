package sn.walloo.common.internal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSender;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.EnvoiCode;

/**
 * Essais (questions-ouvertes I5) : le code part à l'adresse du client s'il en a donné une, sinon à
 * la boîte de test ({@code walloo.codes.email-test}). Si l'envoi échoue, le code est écrit dans le
 * journal au niveau WARN, comme le canal « journal », pour que l'essai puisse continuer. Le journal
 * ERROR de l'échec (envoyé à Sentry) ne contient ni le code ni le numéro complet.
 *
 * <p>Ne vérifie pas le téléphone : à remplacer par WhatsApp et SMS avant l'ouverture au public.
 */
@Component
@ConditionalOnProperty(name = "walloo.codes.canal", havingValue = "email")
class EnvoiCodeEmail implements EnvoiCode {

    private static final Logger LOG = LoggerFactory.getLogger(EnvoiCodeEmail.class);

    private final MailSender mail;
    private final String expediteur;
    private final String boiteTest;

    EnvoiCodeEmail(MailSender mail, @Value("${spring.mail.username:}") String expediteur,
                   @Value("${walloo.codes.email-test:}") String boiteTest) {
        this.mail = mail;
        this.expediteur = expediteur;
        this.boiteTest = boiteTest;
    }

    @Override
    public Envoi envoyer(String telephone, String email, String code) {
        var client = email != null && !email.isBlank();
        var destinataire = client ? email.trim() : boiteTest;
        if (destinataire == null || destinataire.isBlank()) {
            LOG.warn("Code non envoyé (ni e-mail du client, ni boîte de test), destinataire {} : {}", telephone, code);
            return new Envoi(Canal.JOURNAL, EnvoiCode.masquerTelephone(telephone));
        }
        var message = new SimpleMailMessage();
        if (!expediteur.isBlank()) {
            message.setFrom("Walloo24 <" + expediteur + ">");
        }
        message.setTo(destinataire);
        message.setSubject(client ? "Walloo24 : votre code " + code : "Walloo24 (essai) : code " + code + " pour " + telephone);
        message.setText("Walloo24 : votre code est " + code + ". Il est valable 10 minutes. Ne le donnez à personne."
                + (client ? "" : "\n\nInscription du " + telephone + " (aucune adresse e-mail donnée)."));
        try {
            mail.send(message);
        } catch (MailException e) {
            // Niveau ERROR : part vers Sentry. Ni code ni numéro complet (deux derniers chiffres seulement).
            var cause = sansCodeNiNumero(e.getMessage(), telephone, code);
            LOG.error("Envoi du code par e-mail impossible ({} : {}), canal e-mail ({}), téléphone se terminant par {}",
                    e.getClass().getSimpleName(), cause, client ? "adresse du client" : "boîte de test",
                    finTelephone(telephone));
            LOG.warn("Code non envoyé (échec de l'envoi par e-mail), destinataire {} : {}", telephone, code);
            return new Envoi(Canal.JOURNAL, EnvoiCode.masquerTelephone(telephone));
        }
        return new Envoi(Canal.EMAIL, client ? EnvoiCode.masquerEmail(destinataire) : "boîte de test");
    }

    /** {@code +221774120815} → {@code ••15} : assez pour recouper, rien de plus. */
    static String finTelephone(String telephone) {
        return telephone == null || telephone.length() < 2 ? "••" : "••" + telephone.substring(telephone.length() - 2);
    }

    /** La cause d'un échec SMTP peut reprendre l'objet du message (code et numéro) : retirés. */
    private static String sansCodeNiNumero(String cause, String telephone, String code) {
        var texte = String.valueOf(cause);
        if (telephone != null && !telephone.isEmpty()) {
            texte = texte.replace(telephone, finTelephone(telephone));
        }
        if (code != null && !code.isEmpty()) {
            texte = texte.replace(code, "[code]");
        }
        return texte;
    }
}
