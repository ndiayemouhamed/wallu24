package sn.walloo.pricing.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.internal.CalculPrime.CapitalPlafonne;
import sn.walloo.pricing.internal.CalculPrime.MontantFixe;
import sn.walloo.pricing.internal.CalculPrime.Plages;
import sn.walloo.pricing.internal.CalculPrime.PourcentValeur;
import sn.walloo.pricing.internal.CalculPrime.Regle;
import sn.walloo.pricing.internal.CalculPrime.Valeur;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit {@code docs/tarification/regles_garanties.json} (embarqué dans le jar) et contrôle chaque règle :
 * catégorie CAT1 à CAT5, garantie hors RC (barème à part), méthode connue, taux entre 0 et 1,
 * montants positifs, plages croissantes sans chevauchement, une seule règle par (catégorie, garantie).
 */
class LecteurReglesGaranties {

    static final String FICHIER = "referentiel/tarification/regles_garanties.json";

    private final ChargeurJsonc chargeur;

    LecteurReglesGaranties(ChargeurJsonc chargeur) {
        this.chargeur = chargeur;
    }

    /** Les règles telles qu'écrites dans le fichier (contenu de la première version de chaque compagnie, BO-T4). */
    List<JsonNode> noeuds() {
        lire();   // contrôle
        var liste = new ArrayList<JsonNode>();
        tableau().forEach(liste::add);
        return List.copyOf(liste);
    }

    private JsonNode tableau() {
        try (var flux = new ClassPathResource(FICHIER).getInputStream()) {
            return chargeur.lire("regles_garanties.json", new String(flux.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("Référentiel introuvable : classpath:" + FICHIER, e);
        }
    }

    List<Regle> lire() {
        var tableau = tableau();
        var regles = new ArrayList<Regle>();
        var anomalies = new ArrayList<String>();
        var cles = new HashSet<String>();
        int i = 0;
        for (var n : tableau) {
            var ou = "regles_garanties.json[" + i++ + "]";
            try {
                var regle = regle(n);
                if (!cles.add(regle.categorie() + "/" + regle.garantie())) {
                    anomalies.add(ou + " : règle en double pour " + regle.categorie() + "/" + regle.garantie());
                }
                regles.add(regle);
            } catch (IllegalArgumentException e) {
                anomalies.add(ou + " : " + e.getMessage());
            }
        }
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Règles des garanties invalides :\n - " + String.join("\n - ", anomalies));
        }
        return List.copyOf(regles);
    }

    /** Une règle au format du fichier (aussi celui des versions de tarif, BO-T4) ; IllegalArgumentException si invalide. */
    static Regle regle(JsonNode n) {
        var categorie = texte(n, "categorie");
        var garantie = texte(n, "garantie");
        if (!categorie.matches("^CAT[1-5]$")) {
            throw new IllegalArgumentException("catégorie « " + categorie + " » hors CAT1 à CAT5");
        }
        if (garantie.equals("RC")) {
            throw new IllegalArgumentException("la RC se tarife par barème, pas par règle");
        }
        return switch (texte(n, "methode")) {
            case "POURCENT_VALEUR_DECLAREE" -> new PourcentValeur(categorie, garantie, Valeur.DECLAREE, taux(n, "taux"),
                    montantFacultatif(n, "minimum"), montantFacultatif(n, "maximum"));
            case "POURCENT_VALEUR_NEUVE" -> new PourcentValeur(categorie, garantie, Valeur.NEUVE, taux(n, "taux"),
                    montantFacultatif(n, "minimum"), montantFacultatif(n, "maximum"));
            case "PLAGES_PUISSANCE" -> new Plages(categorie, garantie, plages(n));
            case "POURCENT_CAPITAL_PLAFONNE" -> new CapitalPlafonne(categorie, garantie, taux(n, "taux"),
                    montant(n, "plafond"), taux(n, "partValeurDeclaree"));
            case "MONTANT_FIXE" -> new MontantFixe(categorie, garantie, montant(n, "montant"));
            default -> throw new IllegalArgumentException("méthode inconnue « " + texte(n, "methode") + " »");
        };
    }

    private static List<Plages.Plage> plages(JsonNode n) {
        var tableau = n.get("plages");
        if (tableau == null || tableau.getNodeType() != JsonNodeType.ARRAY || tableau.isEmpty()) {
            throw new IllegalArgumentException("« plages » absent ou vide");
        }
        var liste = new ArrayList<Plages.Plage>();
        Integer finPrecedente = 0;
        for (var p : tableau) {
            var de = (int) montant(p, "de");
            var a = montantFacultatif(p, "a");
            if (finPrecedente == null || de != finPrecedente + 1) {
                throw new IllegalArgumentException("plages non contiguës à partir de " + de + " CV");
            }
            if (a != null && a < de) {
                throw new IllegalArgumentException("plage " + de + "-" + a + " inversée");
            }
            liste.add(new Plages.Plage(de, a == null ? null : a.intValue(), montant(p, "montant")));
            finPrecedente = a == null ? null : a.intValue();
        }
        return liste;
    }

    private static String texte(JsonNode n, String champ) {
        var v = n.get(champ);
        if (v == null || v.getNodeType() != JsonNodeType.STRING || v.asString().isBlank()) {
            throw new IllegalArgumentException("« " + champ + " » absent");
        }
        return v.asString().strip();
    }

    /** Taux en fraction, écrit en texte (« 0.0021 ») pour éviter les flottants ; entre 0 et 1. */
    private static BigDecimal taux(JsonNode n, String champ) {
        var v = n.get(champ);
        BigDecimal taux;
        try {
            taux = v != null && v.getNodeType() == JsonNodeType.STRING ? new BigDecimal(v.asString().strip())
                    : v != null && v.isNumber() ? v.decimalValue() : null;
        } catch (NumberFormatException e) {
            taux = null;
        }
        if (taux == null || taux.signum() < 0 || taux.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("« " + champ + " » absent ou hors 0 à 1");
        }
        return taux;
    }

    private static long montant(JsonNode n, String champ) {
        var m = montantFacultatif(n, champ);
        if (m == null) {
            throw new IllegalArgumentException("« " + champ + " » absent");
        }
        return m;
    }

    private static Long montantFacultatif(JsonNode n, String champ) {
        var v = n.get(champ);
        if (v == null || v.isNull()) {
            return null;
        }
        if (!v.isIntegralNumber() || v.asLong() < 0) {
            throw new IllegalArgumentException("« " + champ + " » doit être un entier positif");
        }
        return v.asLong();
    }
}
