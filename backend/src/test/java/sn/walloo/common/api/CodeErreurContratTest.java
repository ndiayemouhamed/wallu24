package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

/** L'énumération, le contrat OpenAPI et api/codes-erreur.md listent exactement les mêmes codes. */
class CodeErreurContratTest {

    private static final Path API = Path.of("..", "api");
    private static final Pattern LIGNE_TABLEAU = Pattern.compile("^\\| `([A-Z_]+)` \\| (\\d{3}) \\| ([^|]+) \\|");

    private final List<String> codesJava = Arrays.stream(CodeErreur.values()).map(Enum::name).toList();

    @Test
    @SuppressWarnings("unchecked")
    void leSchemaOpenApiListeLesMemesCodesDansLeMemeOrdre() throws IOException {
        Map<String, Object> contrat;
        try (var lecteur = Files.newBufferedReader(API.resolve("openapi.yaml"))) {
            contrat = new Yaml().load(lecteur);
        }
        var schemas = (Map<String, Object>) ((Map<String, Object>) contrat.get("components")).get("schemas");
        var codesContrat = (List<String>) ((Map<String, Object>) schemas.get("CodeErreur")).get("enum");

        assertThat(codesContrat).containsExactlyElementsOf(codesJava);
    }

    @Test
    void leTableauDocumenteLesMemesCodesStatutsEtTitres() throws IOException {
        Map<String, String[]> documentes = new LinkedHashMap<>();
        for (var ligne : Files.readAllLines(API.resolve("codes-erreur.md"))) {
            var m = LIGNE_TABLEAU.matcher(ligne);
            if (m.find()) {
                documentes.put(m.group(1), new String[] {m.group(2), m.group(3).trim()});
            }
        }

        assertThat(documentes.keySet()).containsExactlyElementsOf(codesJava);
        for (var code : CodeErreur.values()) {
            assertThat(documentes.get(code.name()))
                    .as(code.name())
                    .containsExactly(String.valueOf(code.statutHttp()), code.titre());
        }
    }

    @Test
    void typeUriEnKebabCase() {
        assertThat(CodeErreur.CATEGORIE_NON_SUPPORTEE.typeUri()).isEqualTo("urn:walloo24:erreur:categorie-non-supportee");
    }

    @Test
    void codeParDefautSelonLeStatut() {
        assertThat(CodeErreur.pourStatut(405)).isEqualTo(CodeErreur.METHODE_NON_SUPPORTEE);
        assertThat(CodeErreur.pourStatut(413)).isEqualTo(CodeErreur.FICHIER_TROP_VOLUMINEUX);
        assertThat(CodeErreur.pourStatut(415)).isEqualTo(CodeErreur.TYPE_MEDIA_NON_SUPPORTE);
        assertThat(CodeErreur.pourStatut(406)).isEqualTo(CodeErreur.REQUETE_INVALIDE);
        assertThat(CodeErreur.pourStatut(503)).isEqualTo(CodeErreur.ERREUR_INTERNE);
    }
}
