package sn.walloo.catalogue.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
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
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * BO-T2 : catalogue administré depuis le back office. Critère de sortie : une compagnie
 * désactivée n'apparaît plus dans une simulation. Mêmes propriétés que OrganisationIT
 * (contexte Spring et conteneur partagés) ; chaque test remet les données de démonstration.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AdministrationCatalogueIT {

    private static final String MOT_DE_PASSE = "Un-mot-de-passe-solide-42";
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0, 0, 0};

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String suffixe = Long.toString(ThreadLocalRandom.current().nextLong(1L << 30), 36).toUpperCase();

    private String plateforme;
    private String gestionnaire;
    private String vendeur;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        var operateur = UUID.fromString(lire(envoyer("POST", "/operateurs", plateforme, operateur())).get("id").asString());
        gestionnaire = connecter(compte(operateur, "GESTIONNAIRE_OPERATEUR"), MOT_DE_PASSE);
        vendeur = connecter(compte(operateur, "VENDEUR"), MOT_DE_PASSE);
    }

    /** Les compagnies de test sont retirées : CatalogueIT attend les 3 compagnies de démonstration. */
    @AfterAll
    void nettoyer() {
        for (var prefixe : List.of("T", "P")) {
            var code = prefixe + suffixe;
            for (var table : List.of("compagnie_garantie", "produit_sous_branche", "produit_branche")) {
                jdbc.sql("DELETE FROM catalogue." + table + " WHERE compagnie_code = :c").param("c", code).update();
            }
            jdbc.sql("DELETE FROM catalogue.compagnie WHERE code = :c").param("c", code).update();
        }
    }

    @Test
    void lectureReserveeAuxComptesDuCatalogue() throws Exception {
        assertThat(envoyer("GET", "/catalogue/compagnies", vendeur, null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/catalogue/compagnies", null, null).statusCode()).isEqualTo(401);
        var liste = lire(envoyer("GET", "/catalogue/compagnies", gestionnaire, null));
        assertThat(codes(liste, "code")).contains("AXA", "NSIA", "ALLIANZ");
        var branches = lire(envoyer("GET", "/catalogue/branches", gestionnaire, null));
        var auto = trouver(branches, "type", "AUTO");
        assertThat(codes(auto.get("garanties"), "code")).contains("RC", "VOL");
        assertThat(codes(auto.get("sousBranches"), "categorie")).contains("CAT1", "CAT5");
    }

    @Test
    void compagnieCreeeModifieeEtVersionControlee() throws Exception {
        var code = "T" + suffixe;
        var creee = envoyer("POST", "/catalogue/compagnies", gestionnaire,
                Map.of("code", code, "nom", "Test " + suffixe, "telephone", "+221338000000"));
        assertThat(creee.statusCode()).isEqualTo(201);
        assertThat(lire(creee).get("actif").asBoolean()).isTrue();
        assertThat(envoyer("POST", "/catalogue/compagnies", gestionnaire, Map.of("code", code, "nom", "Autre " + suffixe))
                .statusCode()).isEqualTo(409);
        assertThat(envoyer("POST", "/catalogue/compagnies", vendeur, Map.of("code", "X" + suffixe, "nom", "X " + suffixe))
                .statusCode()).isEqualTo(403);
        assertThat(envoyer("POST", "/catalogue/compagnies", gestionnaire, Map.of("code", "minuscule", "nom", "Y " + suffixe))
                .statusCode()).isEqualTo(400);

        var modif = new HashMap<String, Object>(Map.of("nom", "Test modifiée " + suffixe, "actif", false, "version", 0));
        var r = envoyer("PUT", "/catalogue/compagnies/" + code, gestionnaire, modif);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(lire(r).get("actif").asBoolean()).isFalse();
        assertThat(envoyer("PUT", "/catalogue/compagnies/" + code, gestionnaire, modif).statusCode()).isEqualTo(409);
        assertThat(envoyer("PUT", "/catalogue/compagnies/INCONNUE", gestionnaire, modif).statusCode()).isEqualTo(404);
    }

    @Test
    void logoDeposeEtLu() throws Exception {
        var chemin = "/catalogue/compagnies/AXA/logo";
        assertThat(binaire("PUT", chemin, gestionnaire, "pas une image".getBytes(), "image/png").statusCode()).isEqualTo(415);
        assertThat(binaire("PUT", chemin, gestionnaire, PNG, "image/png").statusCode()).isEqualTo(204);
        var lu = http.send(requete(chemin, gestionnaire).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(lu.statusCode()).isEqualTo(200);
        assertThat(lu.body()).isEqualTo(PNG);
        assertThat(lire(envoyer("GET", "/catalogue/compagnies/AXA", gestionnaire, null)).get("logo").asString()).isEqualTo(chemin);
        assertThat(envoyer("DELETE", chemin, gestionnaire, null).statusCode()).isEqualTo(204);
        assertThat(envoyer("GET", chemin, gestionnaire, null).statusCode()).isEqualTo(404);
    }

    @Test
    void produitDeDemonstrationAvecCategoriesEtGaranties() throws Exception {
        var p = lire(envoyer("GET", "/catalogue/produits/AXA-AUTO", gestionnaire, null));
        assertThat(p.get("actif").asBoolean()).isTrue();
        var cat1 = trouver(p.get("categories"), "categorie", "CAT1");
        assertThat(cat1.get("proposee").asBoolean()).isTrue();
        assertThat(cat1.get("bareme").asBoolean()).isTrue();
        var rc = trouver(p.get("garanties"), "code", "RC");
        assertThat(rc.get("accordee").asBoolean()).isTrue();
        assertThat(rc.get("obligatoire").asBoolean()).isTrue();
        assertThat(codes(lire(envoyer("GET", "/catalogue/produits", gestionnaire, null)), "code")).contains("AXA-AUTO", "NSIA-AUTO");
    }

    @Test
    void unProduitIncompletNePeutPasEtreActive() throws Exception {
        var code = "P" + suffixe;
        envoyer("POST", "/catalogue/compagnies", plateforme, Map.of("code", code, "nom", "Produit " + suffixe));
        var auto = trouver(lire(envoyer("GET", "/catalogue/branches", plateforme, null)), "type", "AUTO").get("id").asInt();
        var cree = envoyer("POST", "/catalogue/produits", gestionnaire, Map.of("compagnie", code, "brancheId", auto));
        assertThat(cree.statusCode()).isEqualTo(201);
        var produit = lire(cree);
        assertThat(produit.get("code").asString()).isEqualTo(code + "-AUTO");
        assertThat(produit.get("actif").asBoolean()).isFalse();
        assertThat(envoyer("POST", "/catalogue/produits", gestionnaire, Map.of("compagnie", code, "brancheId", auto))
                .statusCode()).isEqualTo(409);

        var chemin = "/catalogue/produits/" + code + "-AUTO";
        // Sans RC ni catégorie : refusé, deux manques signalés.
        var vide = envoyer("PUT", chemin, gestionnaire, produit(true, List.of(), List.of("VOL"), 0));
        assertThat(vide.statusCode()).isEqualTo(422);
        assertThat(lire(vide).get("code").asString()).isEqualTo("PRODUIT_INCOMPLET");
        assertThat(lire(vide).get("erreurs").size()).isEqualTo(2);
        // RC et CAT1, mais aucun barème RC pour cette compagnie : refusé.
        var sansBareme = envoyer("PUT", chemin, gestionnaire, produit(true, List.of("CAT1"), List.of("RC"), 0));
        assertThat(sansBareme.statusCode()).isEqualTo(422);
        assertThat(lire(sansBareme).get("erreurs").get(0).get("message").asString()).contains("barème");
        // Inactif : enregistré tel quel.
        var enregistre = envoyer("PUT", chemin, gestionnaire, produit(false, List.of("CAT1"), List.of("RC", "VOL"), 0));
        assertThat(enregistre.statusCode()).isEqualTo(200);
        assertThat(trouver(lire(enregistre).get("garanties"), "code", "VOL").get("accordee").asBoolean()).isTrue();
        assertThat(envoyer("PUT", chemin, gestionnaire, produit(false, List.of("CAT9"), List.of(), 1)).statusCode()).isEqualTo(400);
        assertThat(envoyer("PUT", chemin, vendeur, produit(false, List.of(), List.of(), 1)).statusCode()).isEqualTo(403);
    }

    @Test
    void laResponsabiliteCivileNePeutPasEtreDesactivee() throws Exception {
        var auto = trouver(lire(envoyer("GET", "/catalogue/branches", plateforme, null)), "type", "AUTO");
        var rc = trouver(auto.get("garanties"), "code", "RC");
        var r = envoyer("PUT", "/catalogue/garanties/RC", plateforme,
                Map.of("libelle", rc.get("libelle").asString(), "actif", false, "version", rc.get("version").asInt()));
        assertThat(r.statusCode()).isEqualTo(400);
    }

    /** Critère de sortie de BO-T2. */
    @Test
    void uneCompagnieDesactiveeDisparaitDesSimulations() throws Exception {
        assertThat(compagniesSimulees()).contains("NSIA");
        var nsia = lire(envoyer("GET", "/catalogue/compagnies/NSIA", plateforme, null));
        try {
            assertThat(envoyer("PUT", "/catalogue/compagnies/NSIA", plateforme, modification(nsia, false)).statusCode()).isEqualTo(200);
            assertThat(compagniesSimulees()).doesNotContain("NSIA").contains("AXA");
        } finally {
            var actuelle = lire(envoyer("GET", "/catalogue/compagnies/NSIA", plateforme, null));
            envoyer("PUT", "/catalogue/compagnies/NSIA", plateforme, modification(actuelle, true));
        }
        assertThat(compagniesSimulees()).contains("NSIA");
    }

    // ---------- Outils ----------

    private List<String> compagniesSimulees() throws Exception {
        var corps = Map.of(
                "vehicule", Map.of("categorie", 1, "energie", "ESSENCE", "puissanceFiscaleCv", 8, "remorque", false,
                        "nombrePlaces", 5, "valeurNeuve", 9_000_000, "valeurDeclaree", 6_000_000),
                "garanties", List.of("RC"), "dureeMois", 12,
                "dateDebut", LocalDate.now(ZoneId.of("Africa/Dakar")).toString());
        var r = envoyer("POST", "/simulations/auto", null, corps);
        assertThat(r.statusCode()).isEqualTo(200);
        var codes = new ArrayList<String>();
        lire(r).get("offres").forEach(o -> codes.add(o.get("compagnie").get("code").asString()));
        return codes;
    }

    private static Map<String, Object> modification(JsonNode c, boolean actif) {
        var m = new HashMap<String, Object>();
        for (var champ : List.of("nom", "adresse", "contactNom", "telephone", "email", "registreCommerce")) {
            m.put(champ, c.hasNonNull(champ) ? c.get(champ).asString() : null);
        }
        m.put("actif", actif);
        m.put("version", c.get("version").asInt());
        return m;
    }

    private static Map<String, Object> produit(boolean actif, List<String> categories, List<String> garanties, int version) {
        return Map.of("actif", actif, "categories", categories, "garanties", garanties, "version", version);
    }

    private static List<String> codes(JsonNode liste, String champ) {
        var codes = new ArrayList<String>();
        liste.forEach(n -> codes.add(n.get(champ).asString()));
        return codes;
    }

    private static JsonNode trouver(JsonNode liste, String champ, String valeur) {
        for (var n : liste) {
            if (n.get(champ).asString().equals(valeur)) {
                return n;
            }
        }
        throw new AssertionError(champ + " = " + valeur + " introuvable");
    }

    private Map<String, Object> operateur() {
        var m = new HashMap<String, Object>();
        m.put("nom", "Catalogue " + suffixe);
        m.put("adresse", "Rue 1");
        m.put("ville", "Dakar");
        m.put("pays", "SN");
        m.put("telephone", "+221338000000");
        m.put("email", "cat" + suffixe.toLowerCase() + "@exemple.sn");
        m.put("contactNom", "Diop");
        m.put("contactPrenom", "Awa");
        m.put("contactTelephone", "+221770000000");
        m.put("contactEmail", "awa" + suffixe.toLowerCase() + "@exemple.sn");
        m.put("ninea", "CAT-" + suffixe);
        m.put("registreCommerce", "RC-CAT-" + suffixe);
        return m;
    }

    private String compte(UUID operateur, String profil) {
        var login = profil.toLowerCase() + "." + UUID.randomUUID().toString().substring(0, 8);
        var id = jdbc.sql("INSERT INTO iam.account (operateur_id, login, password_hash) VALUES (:o, :l, :h) RETURNING id")
                .param("o", operateur).param("l", login).param("h", encodeur.encode(MOT_DE_PASSE))
                .query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, :p)")
                .param("a", id).param("p", profil).update();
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
        var r = requete(chemin, jeton).header("Content-Type", "application/json").method(methode, publication);
        return http.send(r.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> binaire(String methode, String chemin, String jeton, byte[] contenu, String type) throws Exception {
        var r = requete(chemin, jeton).header("Content-Type", type).method(methode, HttpRequest.BodyPublishers.ofByteArray(contenu));
        return http.send(r.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpRequest.Builder requete(String chemin, String jeton) {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin));
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return b;
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
