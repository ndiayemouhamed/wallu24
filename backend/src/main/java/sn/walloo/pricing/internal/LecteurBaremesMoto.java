package sn.walloo.pricing.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Engin;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit les barèmes RC moto (catégorie 5) de {@code docs/tarification/tarif_moto_rc_*.json}.
 *
 * <p>Une ligne par compagnie, engin (MOTO, TRIPORTEUR) et tranche de cylindrée en cm³
 * ({@code cylindreeMin}, {@code cylindreeMax} inclus ; {@code cylindreeMax} absent = sans limite).
 * Pour chaque compagnie et engin, les tranches partent de 1 cm³, se suivent sans trou ni
 * chevauchement et la dernière est sans limite : toute cylindrée a un prix.
 */
class LecteurBaremesMoto {

    static final String MOTIF = "classpath*:referentiel/tarification/tarif_moto_rc_*.json";

    record Ligne(String compagnie, Engin engin, int cylindreeMin, Integer cylindreeMax, int montant, String source) {}

    private final ChargeurJsonc chargeur;

    LecteurBaremesMoto(ChargeurJsonc chargeur) {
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
        Map<String, Resource> parNom = new TreeMap<>();
        for (var f : fichiers) {
            parNom.put(f.getFilename(), f);
        }
        var lignes = new ArrayList<Ligne>();
        var anomalies = new ArrayList<String>();
        for (var entree : parNom.entrySet()) {
            lignes.addAll(lireFichier(entree.getKey(), contenu(entree.getValue()), anomalies));
        }
        return verifier(lignes, anomalies);
    }

    /** Contrôle des tranches (séparé pour les tests). */
    List<Ligne> lireTexte(String nom, String texte) {
        var anomalies = new ArrayList<String>();
        return verifier(lireFichier(nom, texte, anomalies), anomalies);
    }

    private static String contenu(Resource r) {
        try (var flux = r.getInputStream()) {
            return new String(flux.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private List<Ligne> lireFichier(String nom, String texte, List<String> anomalies) {
        var lignes = new ArrayList<Ligne>();
        JsonNode tableau = chargeur.lire(nom, texte);
        if (tableau.getNodeType() != JsonNodeType.ARRAY) {
            anomalies.add(nom + " : un tableau est attendu");
            return lignes;
        }
        int i = 0;
        for (var n : tableau) {
            var ou = nom + "[" + i++ + "]";
            var compagnie = texte(n, "compagnie");
            var engin = texte(n, "engin");
            var min = entier(n, "cylindreeMin");
            var max = n.has("cylindreeMax") ? entier(n, "cylindreeMax") : null;
            var tarif = n.get("tarif");
            boolean ok = true;
            if (compagnie == null || compagnie.isBlank()) {
                anomalies.add(ou + " : compagnie absente");
                ok = false;
            }
            Engin e = null;
            try {
                e = engin == null ? null : Engin.valueOf(engin);
            } catch (IllegalArgumentException ex) {
                // signalé ci-dessous
            }
            if (e == null) {
                anomalies.add(ou + " : engin « " + engin + " » au lieu de MOTO ou TRIPORTEUR");
                ok = false;
            }
            if (min == null || min < 1) {
                anomalies.add(ou + " : cylindreeMin absente ou inférieure à 1");
                ok = false;
            }
            if (n.has("cylindreeMax") && (max == null || (min != null && max < min))) {
                anomalies.add(ou + " : cylindreeMax invalide (entier supérieur ou égal à cylindreeMin attendu)");
                ok = false;
            }
            if (tarif == null || !tarif.isIntegralNumber() || tarif.asLong() <= 0 || tarif.asLong() > Integer.MAX_VALUE) {
                anomalies.add(ou + " : tarif absent, non entier ou négatif");
                ok = false;
            }
            if (ok) {
                lignes.add(new Ligne(compagnie, e, min, max, tarif.asInt(), nom));
            }
        }
        return lignes;
    }

    private static List<Ligne> verifier(List<Ligne> lignes, List<String> anomalies) {
        var tri = new ArrayList<>(lignes);
        tri.sort(Comparator.comparing(Ligne::compagnie).thenComparing(Ligne::engin).thenComparingInt(Ligne::cylindreeMin));
        Map<String, List<Ligne>> grilles = new TreeMap<>();
        for (var l : tri) {
            grilles.computeIfAbsent(l.compagnie() + "/" + l.engin(), k -> new ArrayList<>()).add(l);
        }
        grilles.forEach((g, tranches) -> {
            int attendu = 1;
            for (int i = 0; i < tranches.size(); i++) {
                var t = tranches.get(i);
                if (t.cylindreeMin() != attendu) {
                    anomalies.add("barème " + g + " : tranche à partir de " + t.cylindreeMin() + " cm³ au lieu de " + attendu
                            + " (trou ou chevauchement)");
                }
                if (t.cylindreeMax() == null) {
                    if (i != tranches.size() - 1) {
                        anomalies.add("barème " + g + " : seule la dernière tranche peut être sans limite");
                    }
                    break;
                }
                if (i == tranches.size() - 1) {
                    anomalies.add("barème " + g + " : la dernière tranche doit être sans limite (cylindreeMax absente)");
                }
                attendu = t.cylindreeMax() + 1;
            }
        });
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Barèmes RC moto invalides (" + anomalies.size() + " anomalie(s)) :\n - "
                    + String.join("\n - ", anomalies.subList(0, Math.min(50, anomalies.size()))));
        }
        return List.copyOf(tri);
    }

    private static String texte(JsonNode n, String champ) {
        var v = n == null ? null : n.get(champ);
        return v == null || v.getNodeType() != JsonNodeType.STRING ? null : v.asString().strip();
    }

    private static Integer entier(JsonNode n, String champ) {
        var v = n == null ? null : n.get(champ);
        return v == null || !v.isIntegralNumber() || v.asLong() > Integer.MAX_VALUE ? null : v.asInt();
    }
}
