package sn.walloo.catalogue.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.BiFunction;
import org.springframework.core.io.ClassPathResource;
import sn.walloo.catalogue.internal.ReferentielCatalogue.Branche;
import sn.walloo.catalogue.internal.ReferentielCatalogue.Compagnie;
import sn.walloo.catalogue.internal.ReferentielCatalogue.Garantie;
import sn.walloo.catalogue.internal.ReferentielCatalogue.GarantieCompagnie;
import sn.walloo.catalogue.internal.ReferentielCatalogue.ProduitBranche;
import sn.walloo.catalogue.internal.ReferentielCatalogue.ProduitSousBranche;
import sn.walloo.catalogue.internal.ReferentielCatalogue.SousBranche;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.JsoncInvalideException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit {@code docs/catalogue/} tel qu'embarqué dans le jar ({@code classpath:referentiel/catalogue/}).
 * Strict sur la forme ; ne corrige rien, sauf le code des compagnies qui n'existe pas dans la
 * source et se déduit du nom (C6 : « Axa Senegal » → AXA, comme dans branches.json et garanties.json).
 */
class LecteurCatalogue {

    static final String DOSSIER = "referentiel/catalogue/";

    private final ChargeurJsonc chargeur;

    LecteurCatalogue(ChargeurJsonc chargeur) {
        this.chargeur = chargeur;
    }

    ReferentielCatalogue lire() {
        return new ReferentielCatalogue(
                lire("compagnies_assurance.json", (n, ou) -> new Compagnie(codeCompagnie(texte(n, "nom", ou)),
                        entier(n, "id", ou), texte(n, "nom", ou), facultatif(n, "adresse"), facultatif(n, "nom_contact"),
                        facultatif(n, "telephone"), facultatif(n, "mail"), facultatif(n, "registre_commerce"))),
                lire("branches_generic.json", (n, ou) -> new Branche(entier(n, "id", ou), entier(n, "code", ou),
                        texte(n, "typeBranche", ou), libre(n, "libelle", ou), facultatif(n, "description"),
                        facultatif(n, "slogan"), booleen(n, "actif", ou))),
                lire("sous-branches_generic.json", (n, ou) -> new SousBranche(entier(n, "id", ou), entier(n, "code", ou),
                        texte(n, "categorie", ou), entier(n, "brancheId", ou), texte(n, "libelle", ou),
                        facultatif(n, "description"), facultatif(n, "slogan"), booleen(n, "actif", ou),
                        facultatif(n, "titreApplication"), facultatif(n, "sousTitreApplication"))),
                lire("garanties_generic.json", (n, ou) -> new Garantie(texte(n, "code", ou), entier(n, "id", ou),
                        entier(n, "brancheId", ou), texte(n, "libelle", ou), facultatif(n, "description"),
                        booleen(n, "actif", ou))),
                lire("branches.json", (n, ou) -> new ProduitBranche(texte(n, "codeBranche", ou), texte(n, "CA", ou),
                        entier(n, "brancheId", ou), facultatif(n, "libelle"), facultatif(n, "description"),
                        facultatif(n, "slogan"), booleen(n, "actif", ou))),
                lire("sous-branches.json", (n, ou) -> new ProduitSousBranche(texte(n, "code", ou),
                        texte(n, "compagnie", ou), texte(n, "categorie", ou), facultatif(n, "libelle"),
                        facultatif(n, "description"), facultatif(n, "slogan"), booleen(n, "actif", ou))),
                lire("garanties.json", (n, ou) -> new GarantieCompagnie(texte(n, "code", ou), texte(n, "compagnie", ou),
                        texte(n, "garantie", ou), facultatif(n, "libelle"), facultatif(n, "description"),
                        facultatif(n, "slogan"), booleen(n, "actif", ou))));
    }

    /** C6 : premier mot du nom, en majuscules sans accents. */
    static String codeCompagnie(String nom) {
        var premier = nom.strip().split("\\s+")[0];
        var sansAccents = java.text.Normalizer.normalize(premier, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sansAccents.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private <T> List<T> lire(String fichier, BiFunction<JsonNode, String, T> conversion) {
        var ressource = new ClassPathResource(DOSSIER + fichier);
        JsonNode tableau;
        try (var flux = ressource.getInputStream()) {
            tableau = chargeur.lire(fichier, new String(flux.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException("Référentiel introuvable : classpath:" + DOSSIER + fichier, e);
        }
        if (tableau.getNodeType() != JsonNodeType.ARRAY) {
            throw new JsoncInvalideException(fichier, "un tableau est attendu à la racine", null);
        }
        var liste = new ArrayList<T>();
        int i = 0;
        for (var n : tableau) {
            var ou = fichier + "[" + i++ + "]";
            if (n.getNodeType() != JsonNodeType.OBJECT) {
                throw new JsoncInvalideException(ou, "un objet est attendu", null);
            }
            liste.add(conversion.apply(n, ou));
        }
        return liste;
    }

    private static String texte(JsonNode n, String champ, String ou) {
        var valeur = libre(n, champ, ou);
        if (valeur.isBlank()) {
            throw new JsoncInvalideException(ou, "« " + champ + " » est vide", null);
        }
        return valeur;
    }

    /** Texte obligatoire mais pouvant être vide (libellé des branches inactives). */
    private static String libre(JsonNode n, String champ, String ou) {
        var v = n.get(champ);
        if (v == null || v.getNodeType() != JsonNodeType.STRING) {
            throw new JsoncInvalideException(ou, "« " + champ + " » absent ou n'est pas un texte", null);
        }
        return v.asString().strip();
    }

    private static String facultatif(JsonNode n, String champ) {
        var v = n.get(champ);
        if (v == null || v.getNodeType() != JsonNodeType.STRING || v.asString().isBlank()) {
            return null;
        }
        return v.asString().strip();
    }

    private static int entier(JsonNode n, String champ, String ou) {
        var v = n.get(champ);
        if (v == null || v.getNodeType() != JsonNodeType.NUMBER || !v.isIntegralNumber()) {
            throw new JsoncInvalideException(ou, "« " + champ + " » absent ou n'est pas un entier", null);
        }
        return v.asInt();
    }

    private static boolean booleen(JsonNode n, String champ, String ou) {
        var v = n.get(champ);
        if (v == null || v.getNodeType() != JsonNodeType.BOOLEAN) {
            throw new JsoncInvalideException(ou, "« " + champ + " » absent ou n'est pas un booléen", null);
        }
        return v.asBoolean();
    }
}
