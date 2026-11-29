package sn.walloo.common.api;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Prétraitement des fichiers de référence au format « JSONC » de {@code docs/}
 * (questions-ouvertes C1, C2).
 *
 * <p>Seuls les commentaires <em>sur une ligne entière</em> sont reconnus (premiers caractères
 * non blancs : {@code //}). Un {@code //} ailleurs sur une ligne, par exemple dans une URL
 * entre guillemets, n'est pas touché. Les lignes retirées sont remplacées par des lignes
 * vides : les numéros de ligne des erreurs de syntaxe restent ceux du fichier d'origine.
 *
 * <p>Aucune dépendance : l'analyse JSON est faite par {@link ChargeurJsonc}.
 */
public final class Jsonc {

    private Jsonc() {}

    /** Une section : le texte qui suit une ligne de commentaire, jusqu'au commentaire suivant. */
    public record Section(String titre, int ligneTitre, String contenu) {
        public Section {
            Objects.requireNonNull(titre, "titre");
            Objects.requireNonNull(contenu, "contenu");
        }

        /** Vrai si la section ne contient que des blancs. */
        public boolean estVide() {
            return contenu.isBlank();
        }
    }

    /** Remplace chaque ligne de commentaire par une ligne vide. */
    public static String retirerCommentaires(String texte) {
        var lignes = lignes(texte);
        var sortie = new StringBuilder(texte.length());
        for (int i = 0; i < lignes.size(); i++) {
            if (i > 0) {
                sortie.append('\n');
            }
            if (!estCommentaire(lignes.get(i))) {
                sortie.append(lignes.get(i));
            }
        }
        return sortie.toString();
    }

    /**
     * Découpe un fichier qui enchaîne plusieurs documents JSON, chacun précédé d'une ligne
     * de commentaire servant de titre (ex. {@code // #### Garanties Généric ####}).
     *
     * <p>Le titre est le texte du commentaire sans {@code /}, {@code #} ni blancs autour.
     * Un texte non vide avant le premier commentaire forme une section de titre vide.
     * Chaque contenu est précédé d'autant de lignes vides qu'il y a de lignes avant lui :
     * une erreur d'analyse donne la ligne du fichier d'origine.
     */
    public static List<Section> sections(String texte) {
        var lignes = lignes(texte);
        var sections = new ArrayList<Section>();
        String titre = "";
        int ligneTitre = 0;
        int debut = 0;
        for (int i = 0; i <= lignes.size(); i++) {
            boolean fin = i == lignes.size();
            if (fin || estCommentaire(lignes.get(i))) {
                var contenu = contenu(lignes, debut, i);
                if (!(titre.isEmpty() && contenu.isBlank())) {
                    sections.add(new Section(titre, ligneTitre, contenu));
                }
                if (!fin) {
                    titre = titreDe(lignes.get(i));
                    ligneTitre = i + 1;
                    debut = i + 1;
                }
            }
        }
        return List.copyOf(sections);
    }

    static boolean estCommentaire(String ligne) {
        return ligne.stripLeading().startsWith("//");
    }

    private static String titreDe(String ligneCommentaire) {
        var s = ligneCommentaire.strip().substring(2);
        int a = 0;
        int b = s.length();
        while (a < b && estDecoration(s.charAt(a))) {
            a++;
        }
        while (b > a && estDecoration(s.charAt(b - 1))) {
            b--;
        }
        return s.substring(a, b);
    }

    private static boolean estDecoration(char c) {
        return c == '#' || c == '/' || Character.isWhitespace(c);
    }

    private static String contenu(List<String> lignes, int debut, int finExclue) {
        var sortie = new StringBuilder();
        sortie.append("\n".repeat(debut));
        for (int i = debut; i < finExclue; i++) {
            if (i > debut) {
                sortie.append('\n');
            }
            sortie.append(lignes.get(i));
        }
        return sortie.toString();
    }

    private static List<String> lignes(String texte) {
        Objects.requireNonNull(texte, "texte");
        var sansBom = texte.startsWith("﻿") ? texte.substring(1) : texte;
        return List.of(sansBom.split("\r\n|\r|\n", -1));
    }
}
