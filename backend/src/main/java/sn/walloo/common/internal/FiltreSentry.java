package sn.walloo.common.internal;

import io.sentry.Breadcrumb;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.SentryException;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * Aucune donnée personnelle vers Sentry (docs/deploiement.md, section « Sentry »).
 *
 * <p>Appliqué à chaque événement et à chaque élément du fil d'Ariane avant l'envoi : utilisateur
 * retiré ; requête réduite à la méthode et à l'adresse sans paramètres ; numéros de téléphone (et
 * tout numéro d'au moins 9 chiffres), plaques, numéros de châssis et de pièces, e-mails et jetons
 * masqués dans les messages, les exceptions, le fil d'Ariane et les données supplémentaires.
 * Sans DSN, Sentry est désactivé et ce filtre n'est jamais appelé.
 */
@Component
class FiltreSentry implements SentryOptions.BeforeSendCallback, SentryOptions.BeforeBreadcrumbCallback {

    private record Regle(Pattern motif, String remplacement) {
    }

    private static final List<Regle> REGLES = List.of(
            new Regle(Pattern.compile("\\beyJ[\\w-]+\\.[\\w-]+\\.[\\w-]*"), "[jeton]"),
            new Regle(Pattern.compile("(?i)Bearer\\s+[\\w.~+/-]+=*"), "Bearer [jeton]"),
            new Regle(Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.-]+"), "[email]"),
            // Numéro de châssis (VIN) : 17 caractères, sans I, O ni Q, avec lettres et chiffres.
            new Regle(Pattern.compile("\\b(?=[A-HJ-NPR-Z0-9]*\\d)(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\\b"), "[chassis]"),
            // Plaques sénégalaises : DK-1234-AB, AA-123-BC, DK 1234 A…
            new Regle(Pattern.compile("\\b[A-Z]{2}[ -]?\\d{3,4}[ -]?[A-Z]{1,2}\\b"), "[plaque]"),
            // Passeport et autres pièces : une ou deux lettres puis 7 ou 8 chiffres.
            new Regle(Pattern.compile("\\b[A-Z]{1,2}\\d{7,8}\\b"), "[piece]"));

    /** Suite de chiffres et de séparateurs : masquée si elle compte au moins 9 chiffres. */
    private static final Pattern NUMERO = Pattern.compile("(?:\\+|\\b00)?\\d[\\d .-]{7,}\\d");

    static @Nullable String masquer(@Nullable String texte) {
        if (texte == null) {
            return null;
        }
        String resultat = texte;
        for (Regle regle : REGLES) {
            resultat = regle.motif().matcher(resultat).replaceAll(regle.remplacement());
        }
        // Téléphones, CNI (13 chiffres) et tout numéro d'au moins 9 chiffres ; les montants restent.
        return NUMERO.matcher(resultat).replaceAll(m -> m.group().chars().filter(Character::isDigit).count() >= 9
                ? "[numero]" : Matcher.quoteReplacement(m.group()));
    }

    /** Adresse sans paramètres ni fragment, masquée. */
    static @Nullable String masquerUrl(@Nullable String url) {
        return url == null ? null : masquer(url.replaceFirst("[?#].*$", ""));
    }

    private static @Nullable Object masquerValeur(String cle, @Nullable Object valeur) {
        if (valeur instanceof String texte) {
            return "url".equals(cle) ? masquerUrl(texte) : masquer(texte);
        }
        if (valeur == null || valeur instanceof Number || valeur instanceof Boolean) {
            return valeur;
        }
        return "[filtré]";
    }

    private static Map<String, @Nullable Object> masquerValeurs(Map<String, Object> valeurs) {
        Map<String, @Nullable Object> resultat = new LinkedHashMap<>();
        valeurs.forEach((cle, valeur) -> resultat.put(cle, masquerValeur(cle, valeur)));
        return resultat;
    }

    @Override
    public SentryEvent execute(SentryEvent evenement, Hint indice) {
        evenement.setUser(null);
        Message message = evenement.getMessage();
        if (message != null) {
            message.setFormatted(masquer(message.getFormatted()));
            message.setMessage(masquer(message.getMessage()));
            List<String> parametres = message.getParams();
            if (parametres != null) {
                message.setParams(parametres.stream().map(FiltreSentry::masquer).toList());
            }
        }
        List<SentryException> exceptions = evenement.getExceptions();
        if (exceptions != null) {
            exceptions.forEach(e -> e.setValue(masquer(e.getValue())));
        }
        List<Breadcrumb> filAriane = evenement.getBreadcrumbs();
        if (filAriane != null) {
            filAriane.forEach(miette -> execute(miette, indice));
        }
        Map<String, Object> extras = evenement.getExtras();
        if (extras != null) {
            evenement.setExtras(new HashMap<>(masquerValeurs(extras)));
        }
        Request requete = evenement.getRequest();
        if (requete != null) {
            Request reduite = new Request();
            reduite.setMethod(requete.getMethod());
            reduite.setUrl(masquerUrl(requete.getUrl()));
            evenement.setRequest(reduite);
        }
        return evenement;
    }

    @Override
    public Breadcrumb execute(Breadcrumb miette, Hint indice) {
        miette.setMessage(masquer(miette.getMessage()));
        Map<String, Object> donnees = miette.getData();
        if (donnees != null) {
            masquerValeurs(Map.copyOf(donnees)).forEach(miette::setData);
        }
        return miette;
    }
}
