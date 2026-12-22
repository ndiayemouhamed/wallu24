package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;

import io.sentry.Breadcrumb;
import io.sentry.Hint;
import io.sentry.ITransportFactory;
import io.sentry.NoOpTransportFactory;
import io.sentry.Sentry;
import io.sentry.SentryEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.SentryException;
import io.sentry.protocol.User;
import io.sentry.spring.boot4.SentryAutoConfiguration;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Aucune donnée personnelle vers Sentry. */
class FiltreSentryTest {

    private final FiltreSentry filtre = new FiltreSentry();

    /** Jeu de cas commun au back office et à l'application mobile (règles identiques partout). */
    static Stream<Arguments> casCommuns() throws IOException {
        // Tests lancés depuis backend/ (Maven) : le fichier est à la racine du dépôt.
        JsonNode racine = JsonMapper.builder().build()
                .readTree(Files.readString(Path.of("..", "docs", "sentry", "cas-masquage.json")));
        List<Arguments> cas = new ArrayList<>();
        racine.get("cas").forEach(c -> cas.add(Arguments.of(c.get("entree").asString(), c.get("attendu").asString())));
        assertThat(cas).hasSizeGreaterThan(20);
        return cas.stream();
    }

    @ParameterizedTest(name = "« {0} » → « {1} »")
    @MethodSource("casCommuns")
    void masque(String entree, String attendu) {
        assertThat(FiltreSentry.masquer(entree)).isEqualTo(attendu);
    }

    @Test
    void coupeLesTextesTropLongsSansNumeroPartiel() {
        String coupe = FiltreSentry.masquer("x".repeat(FiltreSentry.LONGUEUR_MAX - 5) + " 771234567 suite");
        assertThat(coupe).endsWith(FiltreSentry.MARQUE_TRONQUE).doesNotContainPattern("\\d")
                .hasSizeLessThanOrEqualTo(FiltreSentry.LONGUEUR_MAX + FiltreSentry.MARQUE_TRONQUE.length());
        assertThat(FiltreSentry.masquer("court")).isEqualTo("court");
    }

    static Stream<String> textesLongs() {
        return Stream.of("a".repeat(100_000), "awa.diop-".repeat(11_000), "1".repeat(100_000), "1 ".repeat(50_000),
                "A1".repeat(50_000), "?a&b=c".repeat(16_000), "Key (a".repeat(16_000),
                "3f2a9c10-1234-4567-8901-abcdef123456 2026-12-11 10:15:30 ".repeat(1_800));
    }

    /** Avant : 50 000 caractères sans « @ » → ~10 s (expression quadratique). */
    @ParameterizedTest
    @MethodSource("textesLongs")
    void tempsLineaireSurCentMilleCaracteres(String texte) {
        FiltreSentry.masquerSansTronquer(texte.substring(0, 1_000));
        long debut = System.nanoTime();
        FiltreSentry.masquer(texte);
        assertThat(Duration.ofNanos(System.nanoTime() - debut)).isLessThan(Duration.ofMillis(100));
        // Même sans la coupe à LONGUEUR_MAX, les expressions restent linéaires (quadratique : plusieurs secondes).
        debut = System.nanoTime();
        FiltreSentry.masquerSansTronquer(texte);
        assertThat(Duration.ofNanos(System.nanoTime() - debut)).isLessThan(Duration.ofMillis(500));
    }

    @Test
    void retireLesParametresDesAdresses() {
        assertThat(FiltreSentry.masquerUrl("https://api.walloo24.tech/vehicules/DK-1234-AB?telephone=771234567#x"))
                .isEqualTo("https://api.walloo24.tech/vehicules/[plaque]");
        assertThat(FiltreSentry.masquerUrl(null)).isNull();
    }

    @Test
    void retireLesParametresDesChangementsDePage() {
        var miette = new Breadcrumb();
        miette.setData("from", "/contrats");
        miette.setData("to", "/contrats?q=Awa+Diop#haut");
        assertThat(filtre.execute(miette, new Hint()).getData())
                .containsEntry("from", "/contrats").containsEntry("to", "/contrats");
    }

    @Test
    void retireLaLigneRecopieeParPostgresql() {
        assertThat(FiltreSentry.masquer("ERROR: violates check constraint \"client_nom\"\n"
                + "  Detail: Failing row contains (12, Diop, Awa, 1988-04-02, Rue 10 (Médina), Dakar)."))
                .isEqualTo("ERROR: violates check constraint \"client_nom\"\n  Detail: Failing row contains ([filtré])");
        assertThat(FiltreSentry.masquer("Detail: Key (nom, prenom)=(Diop, Awa) already exists."))
                .isEqualTo("Detail: Key (nom, prenom)=([filtré])");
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

    @AfterEach
    void fermerSentry() {
        Sentry.close();
    }

    /** Avec un DSN, l'autoconfiguration Sentry branche ce filtre sur beforeSend et beforeBreadcrumb. */
    @Test
    void estBrancheSurLesOptionsSentry() {
        new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(SentryAutoConfiguration.class))
                .withPropertyValues("sentry.dsn=http://cle@localhost/1", "sentry.shutdown-timeout-millis=0",
                        "sentry.flush-timeout-millis=0")
                .withBean(ITransportFactory.class, NoOpTransportFactory::getInstance)
                .withBean(FiltreSentry.class, FiltreSentry::new)
                .run(contexte -> {
                    assertThat(contexte).hasNotFailed();
                    SentryOptions options = contexte.getBean(SentryOptions.class);
                    assertThat(options.getBeforeSend()).isInstanceOf(FiltreSentry.class);
                    assertThat(options.getBeforeBreadcrumb()).isInstanceOf(FiltreSentry.class);
                    assertThat(options.isSendDefaultPii()).isFalse();
                });
    }
}
