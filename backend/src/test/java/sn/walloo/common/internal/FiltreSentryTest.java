package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;

import io.sentry.Breadcrumb;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.SentryException;
import io.sentry.protocol.User;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Aucune donnée personnelle vers Sentry. */
class FiltreSentryTest {

    private final FiltreSentry filtre = new FiltreSentry();

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            Client +221 77 123 45 67 introuvable | Client [numero] introuvable
            appel 771234567                      | appel [numero]
            CNI 1234567890123                    | CNI [numero]
            plaque DK-1234-AB refusée            | plaque [plaque] refusée
            plaque AA 123 BC                     | plaque [plaque]
            passeport A01234567                  | passeport [piece]
            châssis VF1RFB00X56789012            | châssis [chassis]
            écrire à awa.diop@exemple.sn         | écrire à [email]
            Authorization: Bearer abc.def-ghi    | Authorization: Bearer [jeton]
            jeton eyJhbGciOi.eyJzdWIi.c2ln       | jeton [jeton]
            Prime 6 000 000 XOF, code 404        | Prime 6 000 000 XOF, code 404
            """)
    void masque(String entree, String attendu) {
        assertThat(FiltreSentry.masquer(entree)).isEqualTo(attendu);
    }

    @Test
    void retireLesParametresDesAdresses() {
        assertThat(FiltreSentry.masquerUrl("https://api.walloo24.tech/vehicules/DK-1234-AB?telephone=771234567#x"))
                .isEqualTo("https://api.walloo24.tech/vehicules/[plaque]");
        assertThat(FiltreSentry.masquerUrl(null)).isNull();
    }

    @Test
    void nettoieUnEvenementComplet() {
        var evenement = new SentryEvent();
        var utilisateur = new User();
        utilisateur.setIpAddress("1.2.3.4");
        evenement.setUser(utilisateur);
        var message = new Message();
        message.setMessage("Erreur inattendue sur {} {}");
        message.setParams(List.of("POST", "/contrats/DK-1234-AB"));
        message.setFormatted("Erreur inattendue sur POST /contrats/DK-1234-AB");
        evenement.setMessage(message);
        var exception = new SentryException();
        exception.setValue("Téléphone 771234567 déjà utilisé");
        evenement.setExceptions(List.of(exception, new SentryException()));
        var miette = new Breadcrumb("Code envoyé à awa@exemple.sn");
        miette.setData("url", "/auth/inscription?telephone=771234567");
        miette.setData("statut", 500);
        miette.setData("corps", Map.of("a", 1));
        evenement.addBreadcrumb(miette);
        evenement.setExtra("numero", "771234567");
        var requete = new Request();
        requete.setMethod("POST");
        requete.setUrl("https://api.walloo24.tech/souscriptions?plaque=DK-1234-AB");
        requete.setCookies("session=secret");
        requete.setQueryString("plaque=DK-1234-AB");
        requete.setHeaders(Map.of("Authorization", "Bearer x"));
        evenement.setRequest(requete);

        var propre = filtre.execute(evenement, new Hint());

        assertThat(propre.getUser()).isNull();
        assertThat(propre.getMessage().getFormatted()).isEqualTo("Erreur inattendue sur POST /contrats/[plaque]");
        assertThat(propre.getMessage().getParams()).containsExactly("POST", "/contrats/[plaque]");
        assertThat(propre.getExceptions().get(0).getValue()).isEqualTo("Téléphone [numero] déjà utilisé");
        assertThat(propre.getExceptions().get(1).getValue()).isNull();
        var miettePropre = propre.getBreadcrumbs().get(0);
        assertThat(miettePropre.getMessage()).isEqualTo("Code envoyé à [email]");
        assertThat(miettePropre.getData()).containsEntry("url", "/auth/inscription")
                .containsEntry("statut", 500).containsEntry("corps", "[filtré]");
        assertThat(propre.getExtras()).containsEntry("numero", "[numero]");
        assertThat(propre.getRequest().getMethod()).isEqualTo("POST");
        assertThat(propre.getRequest().getUrl()).isEqualTo("https://api.walloo24.tech/souscriptions");
        assertThat(propre.getRequest().getCookies()).isNull();
        assertThat(propre.getRequest().getQueryString()).isNull();
        assertThat(propre.getRequest().getHeaders()).isNullOrEmpty();
    }

    @Test
    void accepteUnEvenementMinimal() {
        var evenement = new SentryEvent();
        assertThat(filtre.execute(evenement, new Hint())).isSameAs(evenement);
        assertThat(filtre.execute(new Breadcrumb(), new Hint()).getMessage()).isNull();
    }
}
