package sn.walloo.iam.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.JsoncInvalideException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit {@code docs/rbac/} tel qu'embarqué dans le jar ({@code classpath:referentiel/rbac/}, voir pom.xml).
 *
 * <p>Strict sur la forme (champs présents et du bon type) ; ne corrige rien. Les incohérences
 * entre fichiers (références inconnues, doublons) sont laissées à {@link ControleIntegriteDroits}.
 */
class LecteurReferentielDroits {

    static final String DOSSIER = "referentiel/rbac/";

    private final ChargeurJsonc chargeur;

    LecteurReferentielDroits(ChargeurJsonc chargeur) {
        this.chargeur = chargeur;
    }

    ReferentielDroits lire() {
        return new ReferentielDroits(
                lirePermissions(lireFichier("permissions.json")),
                lireRoles(lireFichier("roles.json")),
                lireProfils(lireFichier("profiles.json")));
    }

    private JsonNode lireFichier(String nom) {
        var ressource = new ClassPathResource(DOSSIER + nom);
        try (var flux = ressource.getInputStream()) {
            var noeud = chargeur.lire(nom, new String(flux.readAllBytes(), StandardCharsets.UTF_8));
            if (noeud.getNodeType() != JsonNodeType.ARRAY) {
                throw new JsoncInvalideException(nom, "un tableau est attendu à la racine", null);
            }
            return noeud;
        } catch (IOException e) {
            throw new UncheckedIOException("Référentiel introuvable : classpath:" + DOSSIER + nom, e);
        }
    }

    private static List<ReferentielDroits.Permission> lirePermissions(JsonNode tableau) {
        var liste = new ArrayList<ReferentielDroits.Permission>();
        int i = 0;
        for (var n : tableau) {
            var ou = "permissions.json[" + i++ + "]";
            liste.add(new ReferentielDroits.Permission(texte(n, "code", ou), texte(n, "libelle", ou)));
        }
        return liste;
    }

    private static List<ReferentielDroits.Role> lireRoles(JsonNode tableau) {
        var liste = new ArrayList<ReferentielDroits.Role>();
        int i = 0;
        for (var n : tableau) {
            var ou = "roles.json[" + i++ + "]";
            liste.add(new ReferentielDroits.Role(
                    texte(n, "code", ou), texte(n, "libelle", ou), texte(n, "type", ou),
                    booleen(n, "locked", ou), codes(n, "permissions", ou)));
        }
        return liste;
    }

    private static List<ReferentielDroits.Profil> lireProfils(JsonNode tableau) {
        var liste = new ArrayList<ReferentielDroits.Profil>();
        int i = 0;
        for (var n : tableau) {
            var ou = "profiles.json[" + i++ + "]";
            liste.add(new ReferentielDroits.Profil(texte(n, "type", ou), texte(n, "libelle", ou), codes(n, "roles", ou)));
        }
        return liste;
    }

    /** Tableau d'objets {@code {"code": "..."}}, forme des références dans les fichiers. */
    private static List<String> codes(JsonNode n, String champ, String ou) {
        var tableau = champ(n, champ, ou, JsonNodeType.ARRAY);
        var liste = new ArrayList<String>();
        int i = 0;
        for (var element : tableau) {
            liste.add(texte(element, "code", ou + "." + champ + "[" + i++ + "]"));
        }
        return liste;
    }

    private static String texte(JsonNode n, String champ, String ou) {
        var valeur = champ(n, champ, ou, JsonNodeType.STRING).asString().strip();
        if (valeur.isEmpty()) {
            throw invalide(ou, "« " + champ + " » est vide");
        }
        return valeur;
    }

    private static boolean booleen(JsonNode n, String champ, String ou) {
        return champ(n, champ, ou, JsonNodeType.BOOLEAN).asBoolean();
    }

    private static JsonNode champ(JsonNode n, String champ, String ou, JsonNodeType type) {
        if (n.getNodeType() != JsonNodeType.OBJECT) {
            throw invalide(ou, "un objet est attendu");
        }
        var valeur = n.get(champ);
        if (valeur == null || valeur.getNodeType() != type) {
            throw invalide(ou, "« " + champ + " » absent ou n'est pas de type " + type);
        }
        return valeur;
    }

    private static JsoncInvalideException invalide(String ou, String message) {
        return new JsoncInvalideException(ou, message, null);
    }
}
