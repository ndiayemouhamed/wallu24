package sn.walloo.organisation.internal;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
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
 * Critère de sortie T6 : un compte de l'opérateur A ne voit rien de l'opérateur B (R4).
 * De bout en bout : HTTP réel, jetons réels, PostgreSQL réel ; stockage des logos en mémoire.
 * Mêmes propriétés que AuthentificationIT : le contexte Spring (et le conteneur) est partagé.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class OrganisationIT {

    private static final String MOT_DE_PASSE = "Un-mot-de-passe-solide-42";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String suffixe = Long.toString(ThreadLocalRandom.current().nextLong(1L << 40), 36).toUpperCase();

    private String plateforme;
    private String adminA;
    private String adminB;
    private String vendeurA;
    private UUID operateurA;
    private UUID operateurB;

    @BeforeAll
    void preparer() throws Exception {
        plateforme = connecter("admin.initial", "Mot-de-passe-initial-1");
        operateurA = UUID.fromString(lire(envoyer("POST", "/operateurs", plateforme, operateur("Alpha"))).get("id").asString());
        operateurB = UUID.fromString(lire(envoyer("POST", "/operateurs", plateforme, operateur("Beta"))).get("id").asString());
        adminA = connecter(compte(operateurA, "ADMIN_OPERATEUR"), MOT_DE_PASSE);
        adminB = connecter(compte(operateurB, "ADMIN_OPERATEUR"), MOT_DE_PASSE);
        vendeurA = connecter(compte(operateurA, "VENDEUR"), MOT_DE_PASSE);
    }

    // ---------- Frais d'opération (L2-T2) ----------

    @Autowired sn.walloo.organisation.api.FraisOperation fraisOperation;

    @Test
    void fraisOperationParDefautPuisFixesParLOperateur() throws Exception {
        var chemin = "/operateurs/" + operateurA + "/frais-operation";
        assertThat(lire(envoyer("GET", chemin, adminA, null)).get("taux").decimalValue()).isEqualByComparingTo("5.00");
        assertThat(fraisOperation.tauxPour(null)).isEqualByComparingTo("5.00");

        var fixe = envoyer("PUT", chemin, adminA, Map.of("taux", 4.5));
        assertThat(fixe.statusCode()).isEqualTo(200);
        assertThat(lire(fixe).get("taux").decimalValue()).isEqualByComparingTo("4.50");
        assertThat(lire(envoyer("GET", chemin, plateforme, null)).get("taux").decimalValue()).isEqualByComparingTo("4.50");
        assertThat(fraisOperation.tauxPour(operateurA)).isEqualByComparingTo("4.50");
        assertThat(fraisOperation.tauxPour(operateurB)).isEqualByComparingTo("5.00");
    }

    @Test
    void fraisOperationCloisonnesEtControles() throws Exception {
        var cheminA = "/operateurs/" + operateurA + "/frais-operation";
        assertThat(envoyer("GET", cheminA, adminB, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("PUT", cheminA, adminB, Map.of("taux", 1)).statusCode()).isEqualTo(404);
        assertThat(envoyer("PUT", cheminA, vendeurA, Map.of("taux", 1)).statusCode()).isEqualTo(403);
        var horsLimites = envoyer("PUT", cheminA, plateforme, Map.of("taux", 100.5));
        assertThat(horsLimites.statusCode()).isEqualTo(400);
        assertThat(lire(horsLimites).get("erreurs").get(0).get("champ").asString()).isEqualTo("taux");
        assertThat(envoyer("PUT", cheminA, plateforme, Map.of("taux", 3.333)).statusCode()).isEqualTo(400);
    }

    // ---------- Opérateurs ----------

    @Test
    void creationParLaPlateformeAvecCodeGenere() throws Exception {
        var r = envoyer("POST", "/operateurs", plateforme, operateur("Société Générale"));

        assertThat(r.statusCode()).isEqualTo(201);
        var o = lire(r);
        assertThat(r.headers().firstValue("Location")).hasValue("/operateurs/" + o.get("id").asString());
        assertThat(o.get("code").asString()).matches("^SN-SOCIETEGENERALE" + suffixe + "-[0-9]{4}$");
        assertThat(o.get("statut").asString()).isEqualTo("ACTIF");
        assertThat(o.get("version").asInt()).isZero();
        assertThat(o.get("logo").isNull()).isTrue();
        assertThat(o.get("contactPrenom").asString()).isEqualTo("Awa");
    }

    @Test
    void chacunNeVoitQueSonOperateur() throws Exception {
        var listeA = lire(envoyer("GET", "/operateurs", adminA, null));
        assertThat(listeA.get("totalElements").asLong()).isEqualTo(1);
        assertThat(listeA.get("contenu").get(0).get("id").asString()).isEqualTo(operateurA.toString());

        assertThat(envoyer("GET", "/operateurs/" + operateurA, adminA, null).statusCode()).isEqualTo(200);
        assertThat(envoyer("GET", "/operateurs/" + operateurA, vendeurA, null).statusCode()).isEqualTo(200);
        var autre = envoyer("GET", "/operateurs/" + operateurB, adminA, null);
        assertThat(autre.statusCode()).isEqualTo(404);
        assertThat(lire(autre).get("code").asString()).isEqualTo("RESSOURCE_INTROUVABLE");

        var tous = lire(envoyer("GET", "/operateurs?taille=100&q=" + suffixe, plateforme, null));
        assertThat(tous.get("totalElements").asLong()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void rechercheSansAccentsNiCasse() throws Exception {
        envoyer("POST", "/operateurs", plateforme, operateur("Téranga Assurances"));
        var page = lire(envoyer("GET", "/operateurs?q=" + enc("teranga assurances " + suffixe.toLowerCase()), plateforme, null));
        assertThat(page.get("totalElements").asLong()).isEqualTo(1);
        assertThat(page.get("contenu").get(0).get("nom").asString()).startsWith("Téranga");
    }

    @Test
    void seulLaPlateformeCreeUnOperateur() throws Exception {
        var r = envoyer("POST", "/operateurs", adminA, operateur("Intrus"));
        assertThat(r.statusCode()).isEqualTo(403);
        assertThat(lire(r).get("code").asString()).isEqualTo("ACCES_REFUSE");
    }

    @Test
    void modificationAvecVerrouOptimiste() throws Exception {
        var id = lire(envoyer("POST", "/operateurs", plateforme, operateur("Gamma"))).get("id").asString();
        var corps = operateur("Gamma");
        corps.put("ville", "Thiès");
        corps.put("statut", "ACTIF");
        corps.put("version", 0);

        var r = envoyer("PUT", "/operateurs/" + id, plateforme, corps);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(lire(r).get("version").asInt()).isEqualTo(1);
        assertThat(lire(r).get("ville").asString()).isEqualTo("Thiès");

        var perime = envoyer("PUT", "/operateurs/" + id, plateforme, corps);
        assertThat(perime.statusCode()).isEqualTo(409);
        assertThat(lire(perime).get("code").asString()).isEqualTo("CONFLIT_VERSION");

        corps.remove("version");
        var sansVersion = envoyer("PUT", "/operateurs/" + id, plateforme, corps);
        assertThat(sansVersion.statusCode()).isEqualTo(400);
        assertThat(lire(sansVersion).get("erreurs").get(0).get("champ").asString()).isEqualTo("version");
    }

    @Test
    void lAdminOperateurModifieLeSienSeulement() throws Exception {
        var version = lire(envoyer("GET", "/operateurs/" + operateurA, adminA, null)).get("version").asInt();
        var corps = operateur("Alpha");
        corps.put("statut", "ACTIF");
        corps.put("version", version);

        assertThat(envoyer("PUT", "/operateurs/" + operateurA, vendeurA, corps).statusCode()).isEqualTo(403);
        assertThat(envoyer("PUT", "/operateurs/" + operateurB, adminA, corps).statusCode()).isEqualTo(404);
        assertThat(envoyer("PUT", "/operateurs/" + operateurA, adminA, corps).statusCode()).isEqualTo(200);
    }

    @Test
    void validationEtUnicites() throws Exception {
        var sansPrenom = operateur("Delta");
        sansPrenom.remove("contactPrenom");
        var r = envoyer("POST", "/operateurs", plateforme, sansPrenom);
        assertThat(r.statusCode()).isEqualTo(400);
        assertThat(lire(r).get("code").asString()).isEqualTo("VALIDATION_ECHOUEE");
        assertThat(lire(r).get("erreurs").get(0).get("champ").asString()).isEqualTo("contactPrenom");

        var doublon = operateur("Epsilon");
        doublon.put("email", "contact.alpha." + suffixe.toLowerCase() + "@EXEMPLE.sn");   // même email que Alpha, autre casse
        var conflit = envoyer("POST", "/operateurs", plateforme, doublon);
        assertThat(conflit.statusCode()).isEqualTo(409);
        assertThat(lire(conflit).get("code").asString()).isEqualTo("VALEUR_DEJA_UTILISEE");
        assertThat(lire(conflit).get("erreurs").get(0).get("champ").asString()).isEqualTo("email");

        assertThat(envoyer("GET", "/operateurs?taille=500", plateforme, null).statusCode()).isEqualTo(400);
        assertThat(envoyer("GET", "/operateurs?tri=ville,asc", plateforme, null).statusCode()).isEqualTo(400);
        assertThat(envoyer("GET", "/operateurs/pas-un-uuid", plateforme, null).statusCode()).isEqualTo(400);
        assertThat(envoyer("GET", "/operateurs", null, null).statusCode()).isEqualTo(401);
    }

    // ---------- Réseaux ----------

    @Test
    void reseauxCloisonnesParOperateur() throws Exception {
        var creation = envoyer("POST", "/reseaux", adminA, reseau(operateurA, "RA-" + suffixe));
        assertThat(creation.statusCode()).isEqualTo(201);
        var idReseau = lire(creation).get("id").asString();
        assertThat(lire(creation).get("tauxRemuneration").decimalValue()).isEqualByComparingTo("12.50");

        assertThat(envoyer("POST", "/reseaux", adminA, reseau(operateurB, "RB-" + suffixe)).statusCode()).isEqualTo(403);
        assertThat(envoyer("POST", "/reseaux", vendeurA, reseau(operateurA, "RV-" + suffixe)).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/reseaux/" + idReseau, adminB, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("GET", "/reseaux/" + idReseau, vendeurA, null).statusCode()).isEqualTo(200);

        // Le filtre operateurId est ignoré hors plateforme : B ne voit jamais les réseaux de A.
        var vusParB = lire(envoyer("GET", "/reseaux?taille=100&operateurId=" + operateurA, adminB, null));
        for (var r : vusParB.get("contenu")) {
            assertThat(r.get("operateurId").asString()).isEqualTo(operateurB.toString());
        }
        var vusParPlateforme = lire(envoyer("GET", "/reseaux?operateurId=" + operateurA, plateforme, null));
        assertThat(vusParPlateforme.get("totalElements").asLong()).isGreaterThanOrEqualTo(1);

        var doublon = envoyer("POST", "/reseaux", adminA, reseau(operateurA, "RA-" + suffixe));
        assertThat(doublon.statusCode()).isEqualTo(409);
        assertThat(lire(doublon).get("erreurs").get(0).get("champ").asString()).isEqualTo("code");

        var inconnu = envoyer("POST", "/reseaux", plateforme, reseau(UUID.randomUUID(), "RX-" + suffixe));
        assertThat(inconnu.statusCode()).isEqualTo(404);
    }

    @Test
    void modificationDUnReseauSansChangerCodeNiOperateur() throws Exception {
        var cree = lire(envoyer("POST", "/reseaux", adminA, reseau(operateurA, "RM-" + suffixe)));
        var corps = reseau(operateurB, "AUTRE-CODE");   // ignorés en modification
        corps.put("nom", "Réseau renommé");
        corps.put("statut", "INACTIF");
        corps.put("version", 0);

        var r = envoyer("PUT", "/reseaux/" + cree.get("id").asString(), adminA, corps);

        assertThat(r.statusCode()).isEqualTo(200);
        var modifie = lire(r);
        assertThat(modifie.get("code").asString()).isEqualTo("RM-" + suffixe);
        assertThat(modifie.get("operateurId").asString()).isEqualTo(operateurA.toString());
        assertThat(modifie.get("statut").asString()).isEqualTo("INACTIF");
        assertThat(modifie.get("version").asInt()).isEqualTo(1);
    }

    // ---------- Logos ----------

    @Test
    void logoDeposeLuRemplaceEtSupprime() throws Exception {
        var chemin = "/operateurs/" + operateurA + "/logo";

        assertThat(binaire("PUT", chemin, adminA, LogosEtCodesTest.PNG, "image/png").statusCode()).isEqualTo(204);
        assertThat(lire(envoyer("GET", "/operateurs/" + operateurA, adminA, null)).get("logo").asString()).isEqualTo(chemin);
        var lu = http.send(requete("GET", chemin, adminA).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(lu.statusCode()).isEqualTo(200);
        assertThat(lu.headers().firstValue("Content-Type")).hasValue("image/png");
        assertThat(lu.body()).isEqualTo(LogosEtCodesTest.PNG);

        var svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script><rect width=\"1\" height=\"1\"/></svg>";
        assertThat(binaire("PUT", chemin, adminA, svg.getBytes(UTF_8), "image/svg+xml").statusCode()).isEqualTo(204);
        var svgLu = http.send(requete("GET", chemin, vendeurA).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(svgLu.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("image/svg+xml"));
        assertThat(svgLu.headers().firstValue("Content-Security-Policy")).isPresent();
        assertThat(svgLu.body()).contains("<rect").doesNotContain("script");

        assertThat(envoyer("DELETE", chemin, adminA, null).statusCode()).isEqualTo(204);
        assertThat(envoyer("GET", chemin, adminA, null).statusCode()).isEqualTo(404);
        assertThat(lire(envoyer("GET", "/operateurs/" + operateurA, adminA, null)).get("logo").isNull()).isTrue();
    }

    @Test
    void logoRefuseSelonFormatTailleEtDroits() throws Exception {
        var chemin = "/operateurs/" + operateurA + "/logo";

        var fauxPng = binaire("PUT", chemin, adminA, "texte".getBytes(UTF_8), "image/png");
        assertThat(fauxPng.statusCode()).isEqualTo(415);
        assertThat(lire(fauxPng).get("code").asString()).isEqualTo("TYPE_MEDIA_NON_SUPPORTE");
        assertThat(binaire("PUT", chemin, adminA, LogosEtCodesTest.PNG, "image/gif").statusCode()).isEqualTo(415);

        var gros = new byte[ServiceLogos.TAILLE_MAX + 10];
        System.arraycopy(LogosEtCodesTest.PNG, 0, gros, 0, LogosEtCodesTest.PNG.length);
        var tropGros = binaire("PUT", chemin, adminA, gros, "image/png");
        assertThat(tropGros.statusCode()).isEqualTo(413);
        assertThat(lire(tropGros).get("code").asString()).isEqualTo("FICHIER_TROP_VOLUMINEUX");

        assertThat(binaire("PUT", chemin, vendeurA, LogosEtCodesTest.PNG, "image/png").statusCode()).isEqualTo(403);
        assertThat(binaire("PUT", "/operateurs/" + operateurB + "/logo", adminA, LogosEtCodesTest.PNG, "image/png")
                .statusCode()).isEqualTo(404);
    }

    // ---------- Pays ----------

    @Test
    void senegalActifParDefautEtPaysInactifRefuseALaCreation() throws Exception {
        var tous = lire(envoyer("GET", "/pays", adminA, null));
        assertThat(tous.size()).isGreaterThan(10);
        assertThat(paysDans(tous, "SN").get("actif").asBoolean()).isTrue();
        assertThat(paysDans(tous, "SN").get("libelle").asString()).isEqualTo("Sénégal");
        assertThat(paysDans(tous, "GM").get("actif").asBoolean()).isFalse();
        var actifs = lire(envoyer("GET", "/pays?actif=true", plateforme, null));
        actifs.forEach(p -> assertThat(p.get("actif").asBoolean()).isTrue());
        assertThat(paysDans(actifs, "SN")).isNotNull();
        assertThat(envoyer("GET", "/pays", null, null).statusCode()).isEqualTo(401);

        var gambie = operateur("Gambie");
        gambie.put("pays", "GM");
        var refuse = envoyer("POST", "/operateurs", plateforme, gambie);
        assertThat(refuse.statusCode()).isEqualTo(400);
        assertThat(lire(refuse).get("erreurs").get(0).get("champ").asString()).isEqualTo("pays");
        var reseauGambie = reseau(operateurA, "GAMBIE-" + suffixe);
        reseauGambie.put("pays", "GM");
        assertThat(envoyer("POST", "/reseaux", plateforme, reseauGambie).statusCode()).isEqualTo(400);

        assertThat(envoyer("PUT", "/pays/GM", adminA, Map.of("actif", true)).statusCode()).isEqualTo(403);
        assertThat(envoyer("PUT", "/pays/XX", plateforme, Map.of("actif", true)).statusCode()).isEqualTo(404);
        assertThat(envoyer("PUT", "/pays/GM", plateforme, Map.of()).statusCode()).isEqualTo(400);
        try {
            var active = envoyer("PUT", "/pays/GM", plateforme, Map.of("actif", true));
            assertThat(active.statusCode()).isEqualTo(200);
            assertThat(lire(active).get("actif").asBoolean()).isTrue();
            var cree = envoyer("POST", "/operateurs", plateforme, gambie);
            assertThat(cree.statusCode()).isEqualTo(201);
            assertThat(lire(cree).get("code").asString()).startsWith("GM-");

            // Désactivé ensuite : l'opérateur garde son pays et reste modifiable.
            assertThat(envoyer("PUT", "/pays/GM", plateforme, Map.of("actif", false)).statusCode()).isEqualTo(200);
            gambie.put("statut", "ACTIF");
            gambie.put("version", 0);
            gambie.put("ville", "Banjul");
            assertThat(envoyer("PUT", "/operateurs/" + lire(cree).get("id").asString(), plateforme, gambie).statusCode())
                    .isEqualTo(200);
        } finally {
            envoyer("PUT", "/pays/GM", plateforme, Map.of("actif", false));
        }
    }

    private static JsonNode paysDans(JsonNode liste, String code) {
        for (var p : liste) {
            if (code.equals(p.get("code").asString())) {
                return p;
            }
        }
        return null;
    }

    // ---------- Outils ----------

    private Map<String, Object> operateur(String nom) {
        var cle = nom.toLowerCase().replaceAll("[^a-z]", "") + "." + suffixe.toLowerCase();
        var m = new HashMap<String, Object>();
        m.put("nom", nom + " " + suffixe);
        m.put("adresse", "Avenue Cheikh Anta Diop");
        m.put("ville", "Dakar");
        m.put("pays", "SN");
        m.put("telephone", "+221338000000");
        m.put("email", "contact." + cle + "@exemple.sn");
        m.put("contactNom", "Diop");
        m.put("contactPrenom", "Awa");
        m.put("contactTelephone", "+221770000000");
        m.put("contactEmail", "awa." + cle + "@exemple.sn");
        m.put("ninea", "N-" + cle);
        m.put("registreCommerce", "RC-" + cle);
        m.put("siteWeb", "https://" + cle.replace('.', '-') + ".exemple.sn");
        return m;
    }

    private Map<String, Object> reseau(UUID operateur, String code) {
        var m = new HashMap<String, Object>();
        m.put("operateurId", operateur.toString());
        m.put("code", code);
        m.put("nom", "Réseau " + code);
        m.put("adresse", "Rue 10");
        m.put("ville", "Saint-Louis");
        m.put("pays", "SN");
        m.put("telephone", "+221339000000");
        m.put("email", code.toLowerCase() + "@reseau.sn");
        m.put("tauxRemuneration", 12.5);
        return m;
    }

    /** Crée un compte back office rattaché à l'opérateur ; renvoie son login. */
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
        var corps = Map.of("type", "LOGIN_MOT_DE_PASSE", "login", login, "motDePasse", motDePasse);
        var r = envoyer("POST", "/auth/login", null, corps);
        assertThat(r.statusCode()).as("connexion de " + login).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var publication = corps == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps));
        var r = requete(methode, chemin, jeton).header("Content-Type", "application/json").method(methode, publication);
        return http.send(r.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> binaire(String methode, String chemin, String jeton, byte[] contenu, String type) throws Exception {
        var r = requete(methode, chemin, jeton).header("Content-Type", type)
                .method(methode, HttpRequest.BodyPublishers.ofByteArray(contenu));
        return http.send(r.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpRequest.Builder requete(String methode, String chemin, String jeton) {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin));
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return b;
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }

    private static String enc(String v) {
        return URLEncoder.encode(v, UTF_8);
    }
}
