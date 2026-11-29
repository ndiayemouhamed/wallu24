package sn.walloo.common.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Lit les fichiers de référence de {@code docs/} (JSONC, voir {@link Jsonc}).
 *
 * <p>Strict : clé dupliquée, contenu après le document ou syntaxe invalide lèvent
 * {@link JsoncInvalideException} avec le nom de la source et la ligne d'origine.
 * Le chargeur ne corrige jamais une donnée : il la refuse.
 */
public class ChargeurJsonc {

    private final JsonMapper mapper = JsonMapper.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    /** Un fichier contenant un seul document JSON, avec ou sans commentaires. */
    public JsonNode lire(Path fichier) {
        return lire(fichier.toString(), contenuDe(fichier));
    }

    public JsonNode lire(String source, String texte) {
        return analyser(source, Jsonc.retirerCommentaires(texte));
    }

    /**
     * Un fichier enchaînant plusieurs documents, chacun sous un titre en commentaire
     * (cas de {@code donnees-simulation.json}). Les sections sont rendues dans l'ordre du fichier.
     */
    public Map<String, JsonNode> lireSections(Path fichier) {
        return lireSections(fichier.toString(), contenuDe(fichier));
    }

    public Map<String, JsonNode> lireSections(String source, String texte) {
        var resultat = new LinkedHashMap<String, JsonNode>();
        for (var section : Jsonc.sections(texte)) {
            var nom = source + " [" + (section.titre().isEmpty() ? "début" : section.titre()) + "]";
            if (section.estVide()) {
                throw new JsoncInvalideException(nom, "section vide (ligne " + section.ligneTitre() + ")", null);
            }
            if (resultat.containsKey(section.titre())) {
                throw new JsoncInvalideException(nom, "titre de section en double (ligne " + section.ligneTitre() + ")", null);
            }
            resultat.put(section.titre(), analyser(nom, section.contenu()));
        }
        return resultat;
    }

    private JsonNode analyser(String source, String json) {
        if (json.isBlank()) {
            throw new JsoncInvalideException(source, "aucun contenu JSON", null);
        }
        // Parseur explicite : avec Jackson 3, l'exception levée par readTree(String) peut perdre
        // sa position ; celle du parseur reste fiable pour donner la ligne d'origine.
        JsonParser parseur = null;
        try {
            parseur = mapper.createParser(json);
            JsonNode noeud = mapper.readTree(parseur);
            if (parseur.nextToken() != null) {
                throw new JsoncInvalideException(source,
                        "contenu inattendu après le document JSON" + position(null, parseur), null);
            }
            return noeud;
        } catch (JacksonException e) {
            throw new JsoncInvalideException(source, e.getOriginalMessage() + position(e, parseur), e);
        } finally {
            if (parseur != null) {
                parseur.close();
            }
        }
    }

    /** « (line: L, column: C) », depuis l'exception si elle porte une position, sinon depuis le parseur. */
    private static String position(@Nullable JacksonException e, @Nullable JsonParser parseur) {
        var lieu = e == null ? null : e.getLocation();
        if ((lieu == null || lieu.getLineNr() < 1) && parseur != null) {
            lieu = parseur.currentLocation();
        }
        if (lieu == null || lieu.getLineNr() < 1) {
            return "";
        }
        return " (line: " + lieu.getLineNr() + ", column: " + lieu.getColumnNr() + ")";
    }

    private static String contenuDe(Path fichier) {
        try {
            return Files.readString(fichier, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new JsoncInvalideException(fichier.toString(), "lecture impossible : " + e.getMessage(), e);
        }
    }
}
