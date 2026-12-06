package sn.walloo.simulation.internal;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lit les deux faces d'une carte grise sénégalaise avec un modèle de vision. Le schéma des champs est
 * fixé ici : la réponse est toujours un objet de champs, jamais du texte libre à analyser.
 *
 * <ul>
 *   <li>{@code claude} (défaut) : API Claude (Messages), outil imposé. Sans clé
 *       ({@code ANTHROPIC_API_KEY}), la lecture est désactivée ({@code 503 LECTURE_INDISPONIBLE}) et
 *       l'application propose la saisie à la main.</li>
 *   <li>{@code ollama} : Qwen3-VL ou un autre modèle de vision servi par Ollama ({@code /api/chat}, sortie
 *       structurée par le même schéma), en local ou sur Ollama Cloud ({@code https://ollama.com}, clé
 *       {@code OLLAMA_API_KEY}). Pour essayer sans clé Claude : à réserver aux essais.</li>
 * </ul>
 * Les photos ne sont pas gardées ici ; rien n'est journalisé de leur contenu.
 */
@Component
class LecteurCarteGrise {

    /** Une face de la carte : octets et type d'image vérifié (JPEG, PNG ou WebP). */
    record Image(byte[] octets, String typeMedia) {}

    static final String OUTIL = "carte_grise";
    private static final Logger LOG = LoggerFactory.getLogger(LecteurCarteGrise.class);
    private static final String VERSION_API = "2023-06-01";
    private static final String CONSIGNE = """
            Les deux photos sont le recto puis le verso d'une carte grise sénégalaise (« Certificat \
            d'immatriculation et d'aptitude technique »). Recopie les champs tels qu'ils sont imprimés, sans \
            rien deviner : un champ absent, caché ou illisible est omis et, s'il est douteux, cité dans \
            a_verifier. Recto : n° d'immatriculation, titulaire, date de 1re mise en circulation. Verso : genre (J), \
            carrosserie (J3), marque, appellation commerciale (modèle), énergie (P3), puissance (P6, en CV), \
            cylindrée (P1, en cm3), places assises (S1), catégorie (J1). Si les photos ne montrent pas une carte \
            grise lisible, lisible = false.""";

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final JsonMapper json;
    private final boolean ollama;
    private final URI api;
    private final String cle;
    private final String cleOllama;
    private final String modele;

    LecteurCarteGrise(JsonMapper json,
                      @Value("${walloo.lecture-carte-grise.fournisseur:claude}") String fournisseur,
                      @Value("${walloo.lecture-carte-grise.api:https://api.anthropic.com/v1/messages}") String api,
                      @Value("${walloo.lecture-carte-grise.ollama-api:http://localhost:11434}") String ollamaApi,
                      @Value("${walloo.lecture-carte-grise.cle-api:}") String cle,
                      @Value("${walloo.lecture-carte-grise.ollama-cle:}") String cleOllama,
                      @Value("${walloo.lecture-carte-grise.modele:}") String modele) {
        this.json = json;
        this.ollama = "ollama".equalsIgnoreCase(fournisseur == null ? "" : fournisseur.strip());
        this.api = URI.create(ollama ? ollamaApi.replaceAll("/+$", "") + "/api/chat" : api);
        this.cle = cle == null ? "" : cle.strip();
        this.cleOllama = cleOllama == null ? "" : cleOllama.strip();
        this.modele = modele == null || modele.isBlank()
                ? (ollama ? (this.cleOllama.isEmpty() ? "qwen3-vl:8b" : "qwen3.5") : "claude-sonnet-5-5") : modele.strip();
    }

    /** Claude : une clé est nécessaire ; Ollama : toujours (le serveur répond, ou la lecture tombe en panne). */
    boolean configure() {
        return ollama || !cle.isEmpty();
    }

    /** Champs lus (entrée de l'outil {@value #OUTIL}) ; {@code 503 LECTURE_INDISPONIBLE} si le service ne répond pas. */
    JsonNode lire(Image recto, Image verso) {
        if (!configure()) throw indisponible();
        recto = reduire(recto);
        verso = reduire(verso);
        return ollama ? lireOllama(recto, verso) : lireClaude(recto, verso);
    }

    /** Côté le plus long envoyé au modèle : assez pour lire la carte, 4 à 8 fois moins de tokens qu'une photo brute. */
    static final int COTE_MAX = 1600;

    /**
     * Photo réduite à {@value #COTE_MAX} px de côté (JPEG) avant l'envoi au modèle : moins de tokens,
     * réponse plus rapide. Laissée telle quelle si elle est déjà petite ou si son format n'est pas lu (WebP).
     */
    static Image reduire(Image i) {
        try {
            var source = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(i.octets()));
            if (source == null) return i;
            int l = source.getWidth(), h = source.getHeight();
            if (Math.max(l, h) <= COTE_MAX) return i;
            double r = (double) COTE_MAX / Math.max(l, h);
            int nl = Math.max(1, (int) Math.round(l * r)), nh = Math.max(1, (int) Math.round(h * r));
            var cible = new java.awt.image.BufferedImage(nl, nh, java.awt.image.BufferedImage.TYPE_INT_RGB);
            var g = cible.createGraphics();
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setColor(java.awt.Color.WHITE);
            g.fillRect(0, 0, nl, nh);
            g.drawImage(source, 0, 0, nl, nh, null);
            g.dispose();
            var sortie = new java.io.ByteArrayOutputStream();
            if (!javax.imageio.ImageIO.write(cible, "jpg", sortie)) return i;
            return new Image(sortie.toByteArray(), "image/jpeg");
        } catch (Exception | OutOfMemoryError ex) {
            return i;
        }
    }

    private JsonNode lireClaude(Image recto, Image verso) {
        try {
            var requete = HttpRequest.newBuilder(api).timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .header("x-api-key", cle)
                    .header("anthropic-version", VERSION_API)
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps(recto, verso)))).build();
            var reponse = http.send(requete, HttpResponse.BodyHandlers.ofString());
            if (reponse.statusCode() != 200) {
                LOG.warn("Lecture de carte grise : réponse {} du service de lecture", reponse.statusCode());
                throw indisponible();
            }
            var contenu = json.readTree(reponse.body()).path("content");
            for (int i = 0; i < contenu.size(); i++) {
                var bloc = contenu.get(i);
                if ("tool_use".equals(bloc.path("type").asString()) && OUTIL.equals(bloc.path("name").asString())) {
                    return bloc.path("input");
                }
            }
            LOG.warn("Lecture de carte grise : réponse sans l'outil {}", OUTIL);
            throw indisponible();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw indisponible();
        } catch (ErreurMetier ex) {
            throw ex;
        } catch (Exception ex) {
            LOG.warn("Lecture de carte grise : service injoignable ({})", ex.getClass().getSimpleName());
            throw indisponible();
        }
    }

    /** Ollama : {@code /api/chat}, images en base64, sortie contrainte par le schéma ({@code format}). */
    private JsonNode lireOllama(Image recto, Image verso) {
        try {
            var corps = new LinkedHashMap<String, Object>();
            corps.put("model", modele);
            corps.put("stream", false);
            // Pas de réflexion : la recopie des champs n'en a pas besoin (plus rapide, moins de tokens).
            corps.put("think", false);
            // Ollama Cloud ne prend pas les sorties structurées : le schéma passe alors dans la consigne.
            var cloud = !cleOllama.isEmpty();
            if (!cloud) corps.put("format", schema());
            corps.put("options", Map.of("temperature", 0));
            corps.put("messages", List.of(Map.of("role", "user",
                    "content", CONSIGNE + " Réponds seulement avec l'objet JSON des champs"
                            + (cloud ? ", selon ce schéma JSON : " + json.writeValueAsString(schema()) : "."),
                    "images", List.of(base64(recto), base64(verso)))));
            var construction = HttpRequest.newBuilder(api).timeout(Duration.ofSeconds(180))
                    .header("Content-Type", "application/json");
            // Ollama Cloud (https://ollama.com) : clé en Bearer ; inutile pour un Ollama local.
            if (!cleOllama.isEmpty()) construction.header("Authorization", "Bearer " + cleOllama);
            var requete = construction.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps))).build();
            var reponse = http.send(requete, HttpResponse.BodyHandlers.ofString());
            if (reponse.statusCode() != 200) {
                LOG.warn("Lecture de carte grise (Ollama, {}) : réponse {}", modele, reponse.statusCode());
                throw indisponible();
            }
            var contenu = json.readTree(reponse.body()).path("message").path("content");
            if (contenu.getNodeType() != JsonNodeType.STRING) throw indisponible();
            return json.readTree(objetJson(contenu.asString()));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw indisponible();
        } catch (ErreurMetier ex) {
            throw ex;
        } catch (Exception ex) {
            LOG.warn("Lecture de carte grise (Ollama) : service injoignable ({})", ex.getClass().getSimpleName());
            throw indisponible();
        }
    }

    /** L'objet JSON de la réponse, même entouré de texte ou de balises ```json (modèles sans sortie structurée). */
    static String objetJson(String texte) {
        var debut = texte.indexOf('{');
        var fin = texte.lastIndexOf('}');
        return debut >= 0 && fin > debut ? texte.substring(debut, fin + 1) : texte;
    }

    private static String base64(Image i) {
        return Base64.getEncoder().encodeToString(i.octets());
    }

    private Map<String, Object> corps(Image recto, Image verso) {
        var contenu = List.of(image(recto), image(verso), Map.of("type", "text", "text", CONSIGNE + " Remplis l'outil carte_grise."));
        var corps = new LinkedHashMap<String, Object>();
        corps.put("model", modele);
        corps.put("max_tokens", 1024);
        corps.put("tools", List.of(outil()));
        corps.put("tool_choice", Map.of("type", "tool", "name", OUTIL));
        corps.put("messages", List.of(Map.of("role", "user", "content", contenu)));
        return corps;
    }

    private static Map<String, Object> image(Image i) {
        return Map.of("type", "image", "source", Map.of(
                "type", "base64", "media_type", i.typeMedia(), "data", Base64.getEncoder().encodeToString(i.octets())));
    }

    private static Map<String, Object> outil() {
        return Map.of("name", OUTIL, "description", "Champs lus sur la carte grise", "input_schema", schema());
    }

    /** Schéma des champs lus, commun aux deux fournisseurs. */
    private static Map<String, Object> schema() {
        var texte = Map.of("type", "string");
        var entier = Map.of("type", "integer");
        var proprietes = new LinkedHashMap<String, Object>();
        proprietes.put("lisible", Map.of("type", "boolean", "description", "true si les photos montrent une carte grise lisible"));
        proprietes.put("immatriculation", texte);
        proprietes.put("titulaire", texte);
        proprietes.put("date_premiere_mise_en_circulation", Map.of("type", "string", "description", "JJ/MM/AAAA, comme imprimé"));
        proprietes.put("genre", texte);
        proprietes.put("carrosserie", texte);
        proprietes.put("marque", texte);
        proprietes.put("modele", Map.of("type", "string", "description", "Appellation commerciale"));
        proprietes.put("energie", texte);
        proprietes.put("puissance_cv", entier);
        proprietes.put("cylindree_cm3", entier);
        proprietes.put("places", entier);
        proprietes.put("categorie", texte);
        proprietes.put("a_verifier", Map.of("type", "array", "items", texte,
                "description", "Noms des champs lus avec un doute"));
        return Map.of("type", "object", "properties", proprietes, "required", List.of("lisible"));
    }

    private static ErreurMetier indisponible() {
        return new ErreurMetier(CodeErreur.LECTURE_INDISPONIBLE,
                "La lecture automatique n'est pas disponible pour le moment : remplissez à la main.");
    }
}
