package sn.walloo.catalogue.internal;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import sn.walloo.catalogue.internal.ReferentielCatalogue.ProduitSousBranche;

/**
 * Corrections du catalogue décidées ou retenues (questions-ouvertes.md, section Catalogue) et
 * contrôle d'intégrité. Un catalogue avec anomalie n'est jamais chargé en base.
 */
final class ControleCatalogue {

    private static final Pattern CATEGORIE_DANS_CODE = Pattern.compile("-(CAT[0-9]+)$");

    private ControleCatalogue() {}

    /**
     * C7 : un produit de sous-branche dont la catégorie n'existe pas (« CAT ») prend celle
     * de son code (« NSIA-CAT1 » → CAT1), si elle existe. Idempotent.
     */
    static ReferentielCatalogue corriger(ReferentielCatalogue ref) {
        Set<String> categories = ref.sousBranches().stream().map(ReferentielCatalogue.SousBranche::categorie)
                .collect(Collectors.toSet());
        var produits = new ArrayList<ProduitSousBranche>();
        for (var p : ref.produitsSousBranche()) {
            var m = CATEGORIE_DANS_CODE.matcher(p.code());
            if (!categories.contains(p.categorie()) && m.find() && categories.contains(m.group(1))) {
                produits.add(p.avecCategorie(m.group(1)));
            } else {
                produits.add(p);
            }
        }
        return ref.avecProduitsSousBranche(produits);
    }

    static List<String> anomalies(ReferentielCatalogue ref) {
        var a = new ArrayList<String>();
        doublons(ref.compagnies(), ReferentielCatalogue.Compagnie::code, "compagnie", a);
        doublons(ref.branches(), b -> String.valueOf(b.id()), "branche", a);
        doublons(ref.branches(), ReferentielCatalogue.Branche::type, "type de branche", a);
        doublons(ref.sousBranches(), ReferentielCatalogue.SousBranche::categorie, "sous-branche", a);
        doublons(ref.garanties(), ReferentielCatalogue.Garantie::code, "garantie", a);
        doublons(ref.produitsBranche(), ReferentielCatalogue.ProduitBranche::code, "produit de branche", a);
        doublons(ref.produitsSousBranche(), ProduitSousBranche::code, "produit de sous-branche", a);
        doublons(ref.garantiesCompagnies(), ReferentielCatalogue.GarantieCompagnie::code, "garantie de compagnie", a);
        doublons(ref.garantiesCompagnies(), g -> g.compagnie() + "/" + g.garantie(), "couple compagnie/garantie", a);

        var compagnies = ensemble(ref.compagnies(), ReferentielCatalogue.Compagnie::code);
        var branches = ensemble(ref.branches(), b -> String.valueOf(b.id()));
        var categories = ensemble(ref.sousBranches(), ReferentielCatalogue.SousBranche::categorie);
        var garanties = ensemble(ref.garanties(), ReferentielCatalogue.Garantie::code);

        ref.sousBranches().forEach(s -> exister(branches, String.valueOf(s.brancheId()), "sous-branche " + s.categorie(), "branche", a));
        ref.garanties().forEach(g -> exister(branches, String.valueOf(g.brancheId()), "garantie " + g.code(), "branche", a));
        for (var p : ref.produitsBranche()) {
            exister(compagnies, p.compagnie(), "produit de branche " + p.code(), "compagnie", a);
            exister(branches, String.valueOf(p.brancheId()), "produit de branche " + p.code(), "branche", a);
        }
        for (var p : ref.produitsSousBranche()) {
            exister(compagnies, p.compagnie(), "produit de sous-branche " + p.code(), "compagnie", a);
            exister(categories, p.categorie(), "produit de sous-branche " + p.code(), "catégorie", a);
        }
        for (var g : ref.garantiesCompagnies()) {
            exister(compagnies, g.compagnie(), "garantie de compagnie " + g.code(), "compagnie", a);
            exister(garanties, g.garantie(), "garantie de compagnie " + g.code(), "garantie", a);
        }
        return List.copyOf(a);
    }

    private static <T> Set<String> ensemble(List<T> elements, Function<T, String> cle) {
        return elements.stream().map(cle).collect(Collectors.toSet());
    }

    private static void exister(Set<String> connus, String valeur, String ou, String nature, List<String> a) {
        if (!connus.contains(valeur)) {
            a.add(ou + " : " + nature + " inconnue " + valeur);
        }
    }

    private static <T> void doublons(List<T> elements, Function<T, String> cle, String nature, List<String> a) {
        var vus = new HashSet<String>();
        elements.stream().map(cle).filter(c -> !vus.add(c)).distinct().forEach(c -> a.add(nature + " " + c + " : en double"));
    }
}
