package sn.walloo.organisation.internal;

import java.util.ArrayList;
import java.util.Map;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.organisation.internal.MessagesOrganisation.Statut;

/**
 * Paramètres communs des listes (page, taille, tri, statut, q), validés selon le contrat.
 * Le tri est traduit vers une expression SQL d'une liste fermée : jamais de texte libre en SQL.
 */
record ParametresListe(int page, int taille, String ordreSql, Statut statut, String recherche) {

    static final int TAILLE_DEFAUT = 20;
    static final int TAILLE_MAX = 100;
    static final String TRI_DEFAUT = "nom,asc";

    private static final Map<String, String> TRIS = Map.of(
            "code,asc", "code ASC", "code,desc", "code DESC",
            "nom,asc", "lower(nom) ASC", "nom,desc", "lower(nom) DESC",
            "creeLe,asc", "cree_le ASC", "creeLe,desc", "cree_le DESC");

    static ParametresListe valider(Integer page, Integer taille, String tri, Statut statut, String q) {
        var erreurs = new ArrayList<ErreurChamp>();
        int p = page == null ? 0 : page;
        int t = taille == null ? TAILLE_DEFAUT : taille;
        var cleTri = tri == null || tri.isBlank() ? TRI_DEFAUT : tri;
        if (p < 0) {
            erreurs.add(new ErreurChamp("page", "doit être supérieur ou égal à 0"));
        }
        if (t < 1 || t > TAILLE_MAX) {
            erreurs.add(new ErreurChamp("taille", "doit être compris entre 1 et " + TAILLE_MAX));
        }
        if (!TRIS.containsKey(cleTri)) {
            erreurs.add(new ErreurChamp("tri", "valeurs possibles : code, nom ou creeLe, suivi de ,asc ou ,desc"));
        }
        var recherche = q == null ? null : q.strip();
        if (recherche != null && (recherche.length() < 2 || recherche.length() > 100)) {
            erreurs.add(new ErreurChamp("q", "doit contenir de 2 à 100 caractères"));
        }
        if (!erreurs.isEmpty()) {
            throw new ErreurMetier(CodeErreur.VALIDATION_ECHOUEE,
                    erreurs.size() == 1 ? "1 paramètre est invalide." : erreurs.size() + " paramètres sont invalides.",
                    erreurs);
        }
        return new ParametresListe(p, t, TRIS.get(cleTri), statut, recherche);
    }

    int decalage() {
        return page * taille;
    }

    int totalPages(long total) {
        return (int) ((total + taille - 1) / taille);
    }

    /** Motif LIKE sans accents ni casse, caractères spéciaux échappés (\ % _). */
    String motifRecherche() {
        var echappe = recherche.toLowerCase(java.util.Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + echappe + "%";
    }
}
