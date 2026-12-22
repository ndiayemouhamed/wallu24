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
import java.util.Set;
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
 * masqués dans les messages, les exceptions, le fil d'Ariane et les données supplémentaires ; UUID,
 * dates et heures laissés intacts. Textes coupés à {@link #LONGUEUR_MAX} caractères avant masquage.
 * Cas communs aux trois filtres (backend, back office, mobile) : docs/sentry/cas-masquage.json.
 * Sans DSN, Sentry est désactivé et ce filtre n'est jamais appelé.
 */
@Component
class FiltreSentry implements SentryOptions.BeforeSendCallback, SentryOptions.BeforeBreadcrumbCallback {

    private record Regle(Pattern motif, String remplacement) {
    }

    private static final List<Regle> REGLES = List.of(
            new Regle(Pattern.compile("\\beyJ[\\w-]+\\.[\\w-]+\\.[\\w-]*"), "[jeton]"),
            new Regle(Pattern.compile("(?i)Bearer\\s+[\\w.~+/-]+=*"), "Bearer [jeton]"),
            // Ancrée en début de mot et bornée : temps linéaire, même sur un long texte sans « @ ».
            new Regle(Pattern.compile("(?<![\\w.+-])[\\w.+-]{1,64}@[\\w-]{1,63}\\.[\\w.-]{1,190}"), "[email]"),
            // Numéro de châssis (VIN) : 17 caractères, sans I, O ni Q, avec lettres et chiffres.
            new Regle(Pattern.compile(
                    "(?i)\\b(?=[A-HJ-NPR-Z0-9]{0,16}\\d)(?=[A-HJ-NPR-Z0-9]{0,16}[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\\b"),
                    "[chassis]"),
            // Plaques sénégalaises : DK-1234-AB, AA-123-BC, DK 1234 A ; en minuscules, sans espace (dk-1234-ab).
            new Regle(Pattern.compile("\\b[A-Z]{2}[ -]?\\d{3,4}[ -]?[A-Z]{1,2}\\b"), "[plaque]"),
            new Regle(Pattern.compile("(?i)\\b[a-z]{2}-?\\d{3,4}-?[a-z]{1,2}\\b"), "[plaque]"),
            // Passeport et autres pièces : une ou deux lettres puis 7 ou 8 chiffres.
            new Regle(Pattern.compile("\\b[A-Z]{1,2}\\d{7,8}\\b"), "[piece]"));

    /** Suite de chiffres et de séparateurs, entière : masquée si elle compte au moins 9 chiffres. */
    private static final Pattern NUMERO = Pattern.compile("(?<![\\w+])\\+?\\d[\\d .-]{7,62}\\d(?!\\w)");

    /**
     * Paramètres d'adresse dans un texte libre (?q=…&demo=…) : retirés avec leur valeur (nom cherché,
     * téléphone, code de vérification). Nom de paramètre borné : temps linéaire.
     */
    private static final Pattern PARAMETRE = Pattern.compile("[?&][\\w.%\\[\\]-]{1,64}=[^\\s&\"'<>#]*");

    /** Champs qui portent une adresse : requêtes (url) et changements de page (from, to). */
    private static final Set<String> ADRESSES = Set.of("url", "from", "to");

    /**
     * Détail PostgreSQL d'une contrainte violée : il recopie la ligne ou la valeur refusée (nom, adresse,
     * date de naissance). Seconde protection : le pilote ne le demande déjà plus (logServerErrorDetail).
     */
    private static final Pattern DETAIL_SQL = Pattern.compile("(Failing row contains |Key \\([^)\\n]{1,200}\\)=)\\([^\\n]*");

    // UUID, dates et heures ISO : utiles au diagnostic, laissés intacts (aucune règle ne s'y applique).
    private static final String UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b";
    private static final String HEURE = "[0-2]\\d:[0-5]\\d(?::[0-5]\\d(?:[.,]\\d{1,9})?)?(?!\\d)";
    private static final String DATE = "[12]\\d{3}-[01]\\d-[0-3]\\d(?![\\d-])";
    private static final String DATE_HEURE = "[12]\\d{3}-[01]\\d-[0-3]\\d[T ]" + HEURE;
    private static final Pattern PROTEGE = Pattern.compile(
            "(?i)\\b(?:" + UUID + "|" + DATE_HEURE + "|" + DATE + "|" + HEURE + ")");

    /** Au-delà, le texte est coupé avant d'être masqué (temps borné dans le fil qui journalise). */
    static final int LONGUEUR_MAX = 8_000;
    static final String MARQUE_TRONQUE = "… [tronqué]";

    /** Coupe à LONGUEUR_MAX, en reculant jusqu'au début du mot ou du numéro coupé (rien de partiel). */
    private static String tronquer(String texte) {
        if (texte.length() <= LONGUEUR_MAX) {
            return texte;
        }
        int fin = LONGUEUR_MAX;
        while (fin > LONGUEUR_MAX - 64 && estDansUnMot(texte.charAt(fin - 1))) {
            fin--;
        }
        if (Character.isHighSurrogate(texte.charAt(fin - 1))) {
            fin--;
        }
        return texte.substring(0, fin) + MARQUE_TRONQUE;
    }

    private static boolean estDansUnMot(char c) {
        return (c < 128 && Character.isLetterOrDigit(c)) || "_.+@ -".indexOf(c) >= 0;
    }

    static @Nullable String masquer(@Nullable String texte) {
        return texte == null ? null : masquerSansTronquer(tronquer(texte));
    }

    /** Masque sans couper (visible pour le test de durée) ; UUID, dates et heures recopiés tels quels. */
    static String masquerSansTronquer(String original) {
        String texte = DETAIL_SQL.matcher(original).replaceAll("$1([filtré])");
        texte = PARAMETRE.matcher(texte).replaceAll("");
        StringBuilder resultat = new StringBuilder(texte.length());
        Matcher protege = PROTEGE.matcher(texte);
        int debut = 0;
        while (protege.find()) {
            resultat.append(masquerMorceau(texte.substring(debut, protege.start()))).append(protege.group());
            debut = protege.end();
        }
        return resultat.append(masquerMorceau(texte.substring(debut))).toString();
    }

    private static String masquerMorceau(String texte) {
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
            return ADRESSES.contains(cle) ? masquerUrl(texte) : masquer(texte);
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
