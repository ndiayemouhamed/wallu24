package sn.walloo.contenu.internal;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.Horloge;
import tools.jackson.databind.json.JsonMapper;

/**
 * Dernière version installable de l'application, lue sur l'API d'Expo (EAS Build, distribution
 * interne, compilation terminée). Expo ne donne pas de lien stable « dernière version » : chaque
 * build a sa page ({@code expo.dev/accounts/…/builds/<id>}), ouverte sans compte. Réponse gardée
 * 5 minutes ; sans jeton ou en cas de panne, rien (on se rabat sur le lien du back office).
 */
@Component
class DerniereVersionExpo {

    record Build(String page, int numero) {}

    private record Entree(Optional<Build> build, Instant expire) {}

    private static final Logger LOG = LoggerFactory.getLogger(DerniereVersionExpo.class);
    private static final Duration DUREE = Duration.ofMinutes(5);
    private static final Duration DUREE_ECHEC = Duration.ofMinutes(1);
    private static final String REQUETE = """
            query DerniereVersion($appId: String!, $filter: BuildFilter) {
              app { byId(appId: $appId) {
                builds(offset: 0, limit: 1, filter: $filter) { id appBuildVersion app { slug ownerAccount { name } } }
              } }
            }
            """;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final Map<String, Entree> cache = new ConcurrentHashMap<>();
    private final JsonMapper json;
    private final Horloge horloge;
    private final URI api;
    private final String jeton;
    private final String projet;

    DerniereVersionExpo(JsonMapper json, Horloge horloge, @Value("${walloo.expo.api}") String api,
                        @Value("${walloo.expo.jeton:}") String jeton, @Value("${walloo.expo.projet}") String projet) {
        this.json = json;
        this.horloge = horloge;
        this.api = URI.create(api);
        this.jeton = jeton == null ? "" : jeton.strip();
        this.projet = projet;
    }

    boolean configuree() {
        return !jeton.isEmpty();
    }

    /** android ou ios. */
    Optional<Build> derniere(String plateforme) {
        if (!configuree()) return Optional.empty();
        var maintenant = horloge.maintenant();
        var e = cache.get(plateforme);
        if (e != null && e.expire().isAfter(maintenant)) return e.build();
        var lu = lire(plateforme);
        cache.put(plateforme, new Entree(lu, maintenant.plus(lu.isPresent() ? DUREE : DUREE_ECHEC)));
        return lu;
    }

    private Optional<Build> lire(String plateforme) {
        try {
            var filtre = Map.of("platform", plateforme.toUpperCase(java.util.Locale.ROOT), "status", "FINISHED", "distribution", "INTERNAL");
            var corps = json.writeValueAsString(Map.of("query", REQUETE, "variables", Map.of("appId", projet, "filter", filtre)));
            var requete = HttpRequest.newBuilder(api).timeout(Duration.ofSeconds(5))
                    .header("Content-Type", "application/json").header("Authorization", "Bearer " + jeton)
                    .POST(HttpRequest.BodyPublishers.ofString(corps)).build();
            var reponse = http.send(requete, HttpResponse.BodyHandlers.ofString());
            if (reponse.statusCode() != 200) {
                LOG.warn("API Expo : réponse {} pour la dernière version {}", reponse.statusCode(), plateforme);
                return Optional.empty();
            }
            var builds = json.readTree(reponse.body()).path("data").path("app").path("byId").path("builds");
            if (!builds.isArray() || builds.size() == 0) return Optional.empty();
            var b = builds.get(0);
            var id = texte(b.path("id"));
            var slug = texte(b.path("app").path("slug"));
            var compte = texte(b.path("app").path("ownerAccount").path("name"));
            if (id.isEmpty() || slug.isEmpty() || compte.isEmpty()) return Optional.empty();
            int numero;
            try {
                numero = Integer.parseInt(texte(b.path("appBuildVersion")));
            } catch (NumberFormatException ex) {
                numero = 0;
            }
            return Optional.of(new Build("https://expo.dev/accounts/" + compte + "/projects/" + slug + "/builds/" + id, numero));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception ex) {
            LOG.warn("API Expo injoignable pour la dernière version {} : {}", plateforme, ex.toString());
            return Optional.empty();
        }
    }

    private static String texte(tools.jackson.databind.JsonNode n) {
        return n != null && n.isValueNode() ? n.asString() : "";
    }
}
