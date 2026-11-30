package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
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
                throw new MailSendException("SMTP indisponible");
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
    void destinationsMasquees() {
        assertThat(EnvoiCode.masquerTelephone("+221774120815")).isEqualTo("+221 77 ••• •• 15");
        assertThat(EnvoiCode.masquerEmail("karim.sy@gmail.com")).isEqualTo("k•••@gmail.com");
    }
}
