package sn.walloo.pricing.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Energie;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit les barèmes RC de {@code docs/tarification/tarif_auto_rc_*.json} (embarqués dans le jar).
 *
 * <p>Chaque fichier donne, pour une compagnie, le tarif annuel par énergie ({@code param1}),
 * puissance fiscale ({@code param2}, 1 à 50) et remorque ({@code param3}, O/N). Les barèmes
 * fournis sont ceux de la catégorie 1 (Table_Tarif_RC_AUTO_Cat1, questions-ouvertes T11).
 */
class LecteurBaremesRc {

    static final String MOTIF = "classpath*:referentiel/tarification/tarif_auto_rc_*.json";
    static final String CATEGORIE_DES_FICHIERS = "CAT1";

    record Ligne(String compagnie, String categorie, Energie energie, int puissanceCv, boolean remorque,
                 int montant, String source) {}

    private final ChargeurJsonc chargeur;

    LecteurBaremesRc(ChargeurJsonc chargeur) {
        this.chargeur = chargeur;
    }

    /** Toutes les lignes, triées ; lève une exception listant toutes les anomalies. */
    List<Ligne> lire() {
        Resource[] fichiers;
        try {
            fichiers = new PathMatchingResourcePatternResolver().getResources(MOTIF);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        var lignes = new ArrayList<Ligne>();
        var anomalies = new ArrayList<String>();
        // Ordre stable (empreinte du référentiel) : par nom de fichier.
        Map<String, Resource> parNom = new TreeMap<>();
        for (var f : fichiers) {
            parNom.put(f.getFilename(), f);
        }
        if (parNom.isEmpty()) {
            anomalies.add("aucun fichier " + MOTIF);
        }
        for (var entree : parNom.entrySet()) {
            lireFichier(entree.getKey(), contenu(entree.getValue()), lignes, anomalies);
        }
        return verifier(lignes, anomalies);
    }

    /** Contrôle d'un fichier de barème (séparé pour les tests). */
    List<Ligne> lireTexte(String nom, String texte) {
        var lignes = new ArrayList<Ligne>();
        var anomalies = new ArrayList<String>();
        lireFichier(nom, texte, lignes, anomalies);
        return verifier(lignes, anomalies);
    }

    private static List<Ligne> verifier(List<Ligne> lignes, List<String> anomalies) {
        verifierGrilles(lignes, anomalies);
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Barèmes RC invalides (" + anomalies.size() + " anomalie(s)) :\n - "
                    + String.join("\n - ", anomalies.subList(0, Math.min(50, anomalies.size()))));
        }
        lignes.sort(Comparator.comparing(Ligne::compagnie).thenComparing(Ligne::categorie)
                .thenComparing(Ligne::energie).thenComparingInt(Ligne::puissanceCv).thenComparing(Ligne::remorque));
        return List.copyOf(lignes);
    }

    private static String contenu(Resource ressource) {
        try (var flux = ressource.getInputStream()) {
            return new String(flux.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void lireFichier(String nom, String texte, List<Ligne> lignes, List<String> anomalies) {
        JsonNode tableau = chargeur.lire(nom, texte);
        if (tableau.getNodeType() != JsonNodeType.ARRAY) {
            anomalies.add(nom + " : un tableau est attendu");
            return;
        }
        int i = 0;
        for (var n : tableau) {
            var ou = nom + "[" + i++ + "]";
            var compagnie = texte(n, "compagnie");
            var garantie = texte(n, "garantie");
            var energie = Energie.depuisBareme(texte(n, "param1"));
            var puissance = texte(n, "param2");
            var remorque = texte(n, "param3");
            var tarif = n.get("tarif");
            if (compagnie == null || compagnie.isBlank()) {
                anomalies.add(ou + " : compagnie absente");
                continue;
            }
            if (!(compagnie + "-RC").equals(garantie)) {
                anomalies.add(ou + " : garantie « " + garantie + " » au lieu de " + compagnie + "-RC");
            }
            if (energie == null) {
                anomalies.add(ou + " : énergie inconnue « " + texte(n, "param1") + " »");
            }
            Integer cv = null;
            try {
                cv = puissance == null ? null : Integer.valueOf(puissance);
            } catch (NumberFormatException e) {
                // signalé ci-dessous
            }
            if (cv == null || cv < 1 || cv > 50) {
                anomalies.add(ou + " : puissance « " + puissance + " » hors 1 à 50");
            }
            if (!"O".equals(remorque) && !"N".equals(remorque)) {
                anomalies.add(ou + " : remorque « " + remorque + " » au lieu de O ou N");
            }
            if (tarif == null || !tarif.isIntegralNumber() || tarif.asLong() <= 0 || tarif.asLong() > Integer.MAX_VALUE) {
                anomalies.add(ou + " : tarif absent, non entier ou négatif");
                continue;
            }
            if (energie != null && cv != null && cv >= 1 && cv <= 50 && ("O".equals(remorque) || "N".equals(remorque))) {
                lignes.add(new Ligne(compagnie, CATEGORIE_DES_FICHIERS, energie, cv, "O".equals(remorque),
                        tarif.asInt(), nom));
            }
        }
    }

    /** Chaque (compagnie, catégorie) doit couvrir 5 énergies × 50 puissances × remorque O/N, sans doublon. */
    private static void verifierGrilles(List<Ligne> lignes, List<String> anomalies) {
        var vues = new HashSet<String>();
        var grilles = new TreeMap<String, Integer>();
        for (var l : lignes) {
            var cle = l.compagnie() + "/" + l.categorie() + "/" + l.energie() + "/" + l.puissanceCv() + "/" + l.remorque();
            if (!vues.add(cle)) {
                anomalies.add("ligne en double : " + cle);
            }
            grilles.merge(l.compagnie() + "/" + l.categorie(), 1, Integer::sum);
        }
        var attendu = Energie.values().length * 50 * 2;
        grilles.forEach((g, n) -> {
            if (n != attendu) {
                anomalies.add("barème " + g + " : " + n + " lignes au lieu de " + attendu);
            }
        });
    }

    private static String texte(JsonNode n, String champ) {
        var v = n == null ? null : n.get(champ);
        return v == null || v.getNodeType() != JsonNodeType.STRING ? null : v.asString().strip();
    }
}
