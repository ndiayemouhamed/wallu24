package sn.walloo.common.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import tools.jackson.core.JacksonException;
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
        try {
            return mapper.readTree(json);
        } catch (JacksonException e) {
            throw new JsoncInvalideException(source, e.getMessage(), e);
        }
    }

    private static String contenuDe(Path fichier) {
        try {
            return Files.readString(fichier, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new JsoncInvalideException(fichier.toString(), "lecture impossible : " + e.getMessage(), e);
        }
    }
}
