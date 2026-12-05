package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * BO-T3 à BO-T5 : tarifs versionnés. Critères de sortie : le barème AXA du fichier de démonstration,
 * repris dans un brouillon, redonne les primes actuelles ; une plage de puissance trouée bloque la
 * publication. Une compagnie de test porte les publications, pour ne pas changer les primes des
 * autres tests (contexte et conteneur partagés).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class TarifsIT {

    private static final String MOT_DE_PASSE = "Un-mot-de-passe-solide-42";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;
    @Autowired MoteurTarification moteur;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String compagnie = "TRF" + Long.toString(ThreadLocalRandom.current().nextLong(1L << 30), 36).toUpperCase();

    private String plateforme;
    private String vendeur;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        vendeur = connecter(compte("VENDEUR"), MOT_DE_PASSE);
    }

    @AfterAll
    void nettoyer() {
        jdbc.sql("DELETE FROM pricing.version_tarif WHERE compagnie = :c").param("c", compagnie).update();
        jdbc.sql("DELETE FROM pricing.tarif_rc WHERE compagnie = :c").param("c", compagnie).update();
        jdbc.sql("DELETE FROM pricing.frais_compagnie WHERE compagnie = :c").param("c", compagnie).update();
    }

    @Test
    void chaqueCompagnieDeDemonstrationALaVersionUnPubliee() throws Exception {
        var versions = lire(envoyer("GET", "/tarifs/compagnies/AXA/versions", plateforme, null));
        var premiere = versions.get(versions.size() - 1);
        assertThat(premiere.get("numero").asInt()).isEqualTo(1);
        var v1 = lire(envoyer("GET", "/tarifs/versions/" + premiere.get("id").asString(), plateforme, null));
        assertThat(v1.get("rc").size()).isPositive();
        assertThat(v1.get("frais").size()).isEqualTo(3);
        assertThat(v1.get("regles").size()).isPositive();
        assertThat(v1.get("rcMoto").size()).isEqualTo(8);   // moto : 2 engins × 4 tranches (montants fictifs)
        assertThat(envoyer("GET", "/tarifs/compagnies", vendeur, null).statusCode()).isEqualTo(403);
    }

    /** Barème moto dans le back office : tranches contrôlées avant publication, primes comparées. */
    @Test
    void baremeMotoControleEtCompare() throws Exception {
        var brouillon = lire(envoyer("POST", "/tarifs/compagnies/AXA/versions", plateforme, Map.of("commentaire", "Moto")));
        var id = brouillon.get("id").asString();
        try {
            var tranches = new java.util.ArrayList<Map<String, Object>>();
            brouillon.get("rcMoto").forEach(m -> {
                var tranche = new HashMap<String, Object>();
                tranche.put("engin", m.get("engin").asString());
                tranche.put("de", m.get("de").asInt());
                tranche.put("a", m.get("a") == null || m.get("a").isNull() ? null : m.get("a").asInt());
                tranche.put("montant", m.get("montant").asLong());
                tranches.add(tranche);
            });
            assertThat(tranches).hasSize(8);

            // Trou de 51 à 60 cm³ pour les motos : bloquant.
            var trou = new java.util.ArrayList<Map<String, Object>>();
            for (var m : tranches) {
                var copie = new HashMap<>(m);
                if ("MOTO".equals(copie.get("engin")) && Integer.valueOf(51).equals(copie.get("de"))) {
                    copie.put("de", 61);
                }
                trou.add(copie);
            }
            var modif = modification(brouillon, brouillon.get("rc"));
            modif.put("rcMoto", trou);
            var enregistre = lire(envoyer("PUT", "/tarifs/versions/" + id, plateforme, modif));
            var controle = lire(envoyer("POST", "/tarifs/versions/" + id + "/controle", plateforme, null));
            assertThat(controle.get("bloquants").toString()).contains("Moto · MOTO : aucune prime de 51 à 60 cm³.");

            // Prime 51–125 cm³ relevée : pas de bloquant, écart sur la moto 125 cm³.
            var hausse = new java.util.ArrayList<Map<String, Object>>();
            for (var m : tranches) {
                var copie = new HashMap<>(m);
                if ("MOTO".equals(copie.get("engin")) && Integer.valueOf(51).equals(copie.get("de"))) {
                    copie.put("montant", ((Number) copie.get("montant")).longValue() + 5_000);
                }
                hausse.add(copie);
            }
            var modif2 = modification(enregistre, enregistre.get("rc"));
            modif2.put("rcMoto", hausse);
            assertThat(envoyer("PUT", "/tarifs/versions/" + id, plateforme, modif2).statusCode()).isEqualTo(200);
            controle = lire(envoyer("POST", "/tarifs/versions/" + id + "/controle", plateforme, null));
            assertThat(controle.get("bloquants").size()).isZero();
            var ecarts = new HashMap<String, Long>();
            controle.get("comparaisons").forEach(c -> {
                if (c.get("categorie").asString().equals("CAT5")) {
                    ecarts.put(c.get("vehicule").asString(), c.get("ecart").asLong());
                }
            });
            assertThat(ecarts).containsKeys("Scooter 50 cm³", "Moto 125 cm³", "Moto 600 cm³", "Triporteur 150 cm³");
            assertThat(ecarts.get("Moto 125 cm³")).isPositive();
            assertThat(ecarts.get("Scooter 50 cm³")).isZero();
        } finally {
            assertThat(envoyer("DELETE", "/tarifs/versions/" + id, plateforme, null).statusCode()).isEqualTo(204);
        }
    }

    /** Critère de sortie de BO-T3. */
    @Test
    void leBaremeAxaDuFichierRedonneLesPrimesActuelles() throws Exception {
        var brouillon = lire(envoyer("POST", "/tarifs/compagnies/AXA/versions", plateforme, Map.of("commentaire", "Réimport")));
        var id = brouillon.get("id").asString();
        try {
            assertThat(envoyer("POST", "/tarifs/compagnies/AXA/versions", plateforme, null).statusCode()).isEqualTo(409);
            var lignesFichier = new LecteurBaremesRc(new ChargeurJsonc()).lire().stream().filter(l -> l.compagnie().equals("AXA")).toList();
            var plages = ContenuTarif.enPlages(lignesFichier);
            var modif = modification(brouillon, json.valueToTree(plages));
            assertThat(envoyer("PUT", "/tarifs/versions/" + id, plateforme, modif).statusCode()).isEqualTo(200);

            var controle = lire(envoyer("POST", "/tarifs/versions/" + id + "/controle", plateforme, null));
            assertThat(controle.get("bloquants").size()).isZero();
            assertThat(controle.get("comparaisons").size()).isPositive();
            controle.get("comparaisons").forEach(c -> assertThat(c.get("ecart").asLong()).as(c.toString()).isZero());
            assertThat(controle.get("confirmationRequise").asBoolean()).isFalse();
        } finally {
            assertThat(envoyer("DELETE", "/tarifs/versions/" + id, plateforme, null).statusCode()).isEqualTo(204);
        }
    }

    /** Critère de sortie de BO-T5, puis publication avec confirmation d'un écart de plus de 10 %. */
    @Test
    void controleAvantPublicationEtHistorique() throws Exception {
        var chemin = "/tarifs/compagnies/" + compagnie + "/versions";
        var brouillon = lire(envoyer("POST", chemin, plateforme, null));
        var id = brouillon.get("id").asString();
        assertThat(brouillon.get("rc").size()).isZero();

        // Forme : plage inversée refusée tout de suite.
        var inversee = modification(brouillon, json.valueToTree(List.of(plage(Energie.ESSENCE, 10, 5, 50_000))));
        var refus = envoyer("PUT", "/tarifs/versions/" + id, plateforme, inversee);
        assertThat(refus.statusCode()).isEqualTo(400);
        assertThat(lire(refus).get("erreurs").get(0).get("champ").asString()).isEqualTo("rc[0]");

        // Plage trouée (pas de prime de 11 à 15 CV en diesel) : enregistrée, mais bloquée au contrôle.
        var trouee = new ArrayList<Map<String, Object>>(bareme(100_000));
        trouee.removeIf(p -> p.get("energie").equals("DIESEL"));
        trouee.add(plage(Energie.DIESEL, 1, 10, 100_000));
        trouee.add(plage(Energie.DIESEL, 16, 50, 100_000));
        brouillon = lire(envoyer("PUT", "/tarifs/versions/" + id, plateforme, modification(brouillon, json.valueToTree(trouee))));
        assertThat(publier(id, brouillon, false).statusCode()).isEqualTo(422);   // pas encore contrôlé
        var controle = lire(envoyer("POST", "/tarifs/versions/" + id + "/controle", plateforme, null));
        assertThat(controle.get("bloquants").toString()).contains("DIESEL").contains("11 à 15 CV");
        var bloque = publier(id, brouillon, true);
        assertThat(bloque.statusCode()).isEqualTo(422);
        assertThat(lire(bloque).get("code").asString()).isEqualTo("CONTROLE_TARIF_REQUIS");

        // Barème complet : contrôle propre, publication, le moteur applique la version.
        brouillon = lire(envoyer("PUT", "/tarifs/versions/" + id, plateforme, modification(brouillon, json.valueToTree(bareme(100_000)))));
        assertThat(lire(envoyer("POST", "/tarifs/versions/" + id + "/controle", plateforme, null)).get("bloquants").size()).isZero();
        var publiee = publier(id, brouillon, false);
        assertThat(publiee.statusCode()).isEqualTo(200);
        assertThat(lire(publiee).get("statut").asString()).isEqualTo("PUBLIEE");
        assertThat(primeRc()).isEqualTo(100_000L);

        // +20 % : la publication demande une confirmation.
        var v2 = lire(envoyer("POST", chemin, plateforme, Map.of("commentaire", "Hausse")));
        var id2 = v2.get("id").asString();
        v2 = lire(envoyer("PUT", "/tarifs/versions/" + id2, plateforme, modification(v2, json.valueToTree(bareme(120_000)))));
        var c2 = lire(envoyer("POST", "/tarifs/versions/" + id2 + "/controle", plateforme, null));
        assertThat(c2.get("confirmationRequise").asBoolean()).isTrue();
        assertThat(c2.get("ecartMaxPourcent").decimalValue()).isEqualByComparingTo("20.0");
        assertThat(publier(id2, v2, false).statusCode()).isEqualTo(422);
        assertThat(publier(id2, v2, true).statusCode()).isEqualTo(200);
        assertThat(primeRc()).isEqualTo(120_000L);

        var historique = lire(envoyer("GET", chemin, plateforme, null));
        assertThat(historique.get(0).get("statut").asString()).isEqualTo("PUBLIEE");
        assertThat(historique.get(0).get("differences").get("rc").asInt()).isPositive();
        assertThat(historique.get(1).get("statut").asString()).isEqualTo("ARCHIVEE");

        // Retour à la version 1 : nouvelle version 3, copie de la 1.
        var v3 = lire(envoyer("POST", chemin, plateforme, Map.of("depuis", id)));
        assertThat(v3.get("numero").asInt()).isEqualTo(3);
        assertThat(v3.get("rc").toString()).contains("100000");
        assertThat(envoyer("PUT", "/tarifs/versions/" + v3.get("id").asString(), vendeur, modification(v3, json.valueToTree(bareme(1))))
                .statusCode()).isEqualTo(403);
    }

    // ---------- Outils ----------

    private long primeRc() {
        var r = moteur.calculer(compagnie, new MoteurTarification.Vehicule("CAT1", Energie.ESSENCE, 8, false, 5_000_000, 4_000_000),
                List.of("RC"), 12);
        return r.lignes().get(0).montant();
    }

    private HttpResponse<String> publier(String id, JsonNode version, boolean confirmer) throws Exception {
        var actuelle = lire(envoyer("GET", "/tarifs/versions/" + id, plateforme, null));
        return envoyer("POST", "/tarifs/versions/" + id + "/publication", plateforme,
                Map.of("confirmerEcart", confirmer, "version", actuelle.get("version").asInt()));
    }

    /** Barème CAT1 complet, sans remorque : une plage 1–50 CV par énergie. */
    private static List<Map<String, Object>> bareme(long montant) {
        var l = new ArrayList<Map<String, Object>>();
        for (var e : Energie.values()) {
            l.add(plage(e, 1, 50, montant));
        }
        return l;
    }

    private static Map<String, Object> plage(Energie e, int de, int a, long montant) {
        return Map.of("categorie", "CAT1", "energie", e.name(), "remorque", false, "de", de, "a", a, "montant", montant);
    }

    private static Map<String, Object> modification(JsonNode version, JsonNode rc) {
        var m = new HashMap<String, Object>();
        m.put("commentaire", "essai");
        m.put("rc", rc);
        m.put("regles", version.get("regles"));
        m.put("frais", version.get("frais"));
        m.put("version", version.get("version").asInt());
        return m;
    }

    private String compte(String profil) {
        var login = profil.toLowerCase() + "." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (login, password_hash) VALUES (:l, :h) RETURNING id")
                .param("l", login).param("h", encodeur.encode(MOT_DE_PASSE)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)").param("a", id).param("p", profil).update();
        return login;
    }

    private String connecter(String login, String motDePasse) throws Exception {
        var r = envoyer("POST", "/auth/login", null, Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse));
        assertThat(r.statusCode()).as("connexion de " + login).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var publication = corps == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps));
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", "application/json")
                .method(methode, publication);
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
