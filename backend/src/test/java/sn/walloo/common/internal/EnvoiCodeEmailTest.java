package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailSendException;
import org.springframework.mail.MailSender;
import org.springframework.mail.SimpleMailMessage;
import sn.walloo.common.api.EnvoiCode;
import sn.walloo.common.api.EnvoiCode.Canal;

/** Envoi des codes par e-mail pendant les essais (questions-ouvertes I5). */
class EnvoiCodeEmailTest {

    static class Courrier implements MailSender {
        final List<SimpleMailMessage> envoyes = new ArrayList<>();
        boolean enPanne;

        @Override
        public void send(SimpleMailMessage message) {
            if (enPanne) {
                // Un serveur peut reprendre l'objet du message (qui contient le code) dans son erreur.
                throw new MailSendException("SMTP indisponible pour « " + message.getSubject() + " »");
            }
            envoyes.add(message);
        }

        @Override
        public void send(SimpleMailMessage... messages) {
            for (var m : messages) {
                send(m);
            }
        }
    }

    private final Courrier courrier = new Courrier();
    private final EnvoiCodeEmail envoi = new EnvoiCodeEmail(courrier, "walloo24.test@gmail.com", "equipe@exemple.sn");

    private final Logger journalEnvoi = (Logger) LoggerFactory.getLogger(EnvoiCodeEmail.class);
    private final ListAppender<ILoggingEvent> journal = new ListAppender<>();

    @BeforeEach
    void capterLeJournal() {
        journal.start();
        journalEnvoi.addAppender(journal);
    }

    @AfterEach
    void lacherLeJournal() {
        journalEnvoi.detachAppender(journal);
        journal.stop();
    }

    private List<String> journaux(Level niveau) {
        return journal.list.stream().filter(e -> e.getLevel() == niveau).map(ILoggingEvent::getFormattedMessage).toList();
    }

    @Test
    void leCodePartALAdresseDuClient() {
        var resultat = envoi.envoyer("+221774120815", "karim.sy@gmail.com", "482915");

        assertThat(resultat).isEqualTo(new EnvoiCode.Envoi(Canal.EMAIL, "k•••@gmail.com"));
        var message = courrier.envoyes.getFirst();
        assertThat(message.getTo()).containsExactly("karim.sy@gmail.com");
        assertThat(message.getFrom()).isEqualTo("Walloo24 <walloo24.test@gmail.com>");
        assertThat(message.getText()).contains("482915");
    }

    @Test
    void sansAdresseLeCodePartALaBoiteDeTestAvecLeNumero() {
        var resultat = envoi.envoyer("+221774120815", null, "482915");

        assertThat(resultat.canal()).isEqualTo(Canal.EMAIL);
        var message = courrier.envoyes.getFirst();
        assertThat(message.getTo()).containsExactly("equipe@exemple.sn");
        assertThat(message.getSubject()).contains("482915").contains("+221774120815");
    }

    @Test
    void unePanneSmtpNeBloquePasLEssai() {
        courrier.enPanne = true;

        assertThat(envoi.envoyer("+221774120815", "karim.sy@gmail.com", "482915").canal()).isEqualTo(Canal.JOURNAL);
    }

    @Test
    void leJournalErrorEnvoyeASentryNeContientNiLeCodeNiLeNumero() {
        courrier.enPanne = true;

        envoi.envoyer("+221774120815", "karim.sy@gmail.com", "482915");
        envoi.envoyer("+221774120815", null, "482915");

        var erreurs = journaux(Level.ERROR);
        assertThat(erreurs).hasSize(2).allSatisfy(message -> assertThat(message)
                .contains("SMTP indisponible")
                .contains("••15")
                .doesNotContain("482915")
                .doesNotContain("774120815"));
        assertThat(erreurs.get(0)).contains("adresse du client");
        assertThat(erreurs.get(1)).contains("boîte de test");
        // L'essai continue : le code reste lisible au niveau WARN, qui ne part pas vers Sentry.
        assertThat(journaux(Level.WARN)).hasSize(2).allSatisfy(message -> assertThat(message).contains("482915"));
    }

    @Test
    void finDuTelephone() {
        assertThat(EnvoiCodeEmail.finTelephone("+221774120815")).isEqualTo("••15");
        assertThat(EnvoiCodeEmail.finTelephone(null)).isEqualTo("••");
    }

    @Test
    void destinationsMasquees() {
        assertThat(EnvoiCode.masquerTelephone("+221774120815")).isEqualTo("+221 77 ••• •• 15");
        assertThat(EnvoiCode.masquerEmail("karim.sy@gmail.com")).isEqualTo("k•••@gmail.com");
    }
}
