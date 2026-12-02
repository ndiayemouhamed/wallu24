package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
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
 * Paramètres du compte, de bout en bout : changement du code secret, appareils connectés,
 * suppression du compte (contrats archivés, véhicules effacés, numéro libéré).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestcontainer.class)
class CompteClientIT {

    private static final String PIN = "482915";

    @Value("${local.server.port}") int port;
    @Autowired CompteJdbc comptes;
    @Autowired PasswordEncoder encodeur;
    @Autowired JdbcClient jdbc;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();

    // ---------- Code secret ----------

    @Test
    void changerLeCodeGardeCetAppareilEtDeconnecteLesAutres() throws Exception {
        var telephone = nouveauTelephone();
        creerClient(telephone);
        var ici = connecter(telephone, PIN, "iPhone 13 · iOS 18");
        var ailleurs = connecter(telephone, PIN, "Samsung SM-A155F · Android 14");

        var reponse = envoyer("PUT", "/me/code-secret", acces(ici), "{\"pinActuel\":\"" + PIN + "\",\"nouveauPin\":\"730284\"}");

        assertThat(reponse.statusCode()).isEqualTo(204);
        assertThat(post("/auth/refresh", refresh(ailleurs)).statusCode()).isEqualTo(401);
        assertThat(post("/auth/refresh", refresh(ici)).statusCode()).isEqualTo(200);
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(401);
        assertThat(post("/auth/login", loginPin(telephone, "730284")).statusCode()).isEqualTo(200);
    }

    @Test
    void nouveauCodeIdentiqueOuTropSimpleRefuse() throws Exception {
        var telephone = nouveauTelephone();
        creerClient(telephone);
        var jeton = acces(connecter(telephone, PIN, "Test"));

        var identique = envoyer("PUT", "/me/code-secret", jeton, "{\"pinActuel\":\"" + PIN + "\",\"nouveauPin\":\"" + PIN + "\"}");
        var simple = envoyer("PUT", "/me/code-secret", jeton, "{\"pinActuel\":\"" + PIN + "\",\"nouveauPin\":\"123456\"}");

        assertThat(identique.statusCode()).isEqualTo(400);
        assertThat(lire(identique).get("erreurs").get(0).get("champ").asString()).isEqualTo("nouveauPin");
        assertThat(simple.statusCode()).isEqualTo(400);
        assertThat(lire(simple).get("code").asString()).isEqualTo("VALIDATION_ECHOUEE");
    }

    @Test
    void troisCodesFauxBloquentLeCompteEtFermentLesConnexions() throws Exception {
        var telephone = nouveauTelephone();
        creerClient(telephone);
        var jetons = connecter(telephone, PIN, "Test");

        for (var i = 0; i < 2; i++) {
            var faux = envoyer("PUT", "/me/code-secret", acces(jetons), "{\"pinActuel\":\"000000\",\"nouveauPin\":\"730284\"}");
            assertThat(faux.statusCode()).isEqualTo(422);
            assertThat(lire(faux).get("code").asString()).isEqualTo("CODE_SECRET_INCORRECT");
        }
        assertThat(envoyer("PUT", "/me/code-secret", acces(jetons), "{\"pinActuel\":\"000000\",\"nouveauPin\":\"730284\"}").statusCode())
                .isEqualTo(422);

        assertThat(post("/auth/refresh", refresh(jetons)).statusCode()).isEqualTo(401);
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(401);
    }

    @Test
    void verificationDuCodeAvantFaceId() throws Exception {
        var telephone = nouveauTelephone();
        creerClient(telephone);
        var jeton = acces(connecter(telephone, PIN, "Test"));

        assertThat(envoyer("POST", "/me/code-secret/verification", jeton, "{\"pin\":\"" + PIN + "\"}").statusCode()).isEqualTo(204);
        var faux = envoyer("POST", "/me/code-secret/verification", jeton, "{\"pin\":\"000000\"}");
        assertThat(faux.statusCode()).isEqualTo(422);
        assertThat(lire(faux).get("code").asString()).isEqualTo("CODE_SECRET_INCORRECT");
    }

    // ---------- Appareils connectés ----------

    @Test
    void appareilsListesEtDeconnectes() throws Exception {
        var telephone = nouveauTelephone();
        creerClient(telephone);
        var ici = connecter(telephone, PIN, "iPhone 13 · iOS 18");
        var tablette = connecter(telephone, PIN, "Galaxy Tab · Android 13");
        var ancien = connecter(telephone, PIN, "Tecno Spark · Android 12");

        var liste = lire(get("/me/appareils", acces(ici)));
        assertThat(liste.size()).isEqualTo(3);
        var actuels = 0;
        String idTablette = null;
        for (var a : liste) {
            if (a.get("actuel").asBoolean()) {
                actuels++;
                assertThat(a.get("appareil").asString()).isEqualTo("iPhone 13 · iOS 18");
            }
            if (a.get("appareil").asString().startsWith("Galaxy")) {
                idTablette = a.get("id").asString();
            }
        }
        assertThat(actuels).isEqualTo(1);

        assertThat(envoyer("DELETE", "/me/appareils/" + idTablette, acces(ici), null).statusCode()).isEqualTo(204);
        assertThat(post("/auth/refresh", refresh(tablette)).statusCode()).isEqualTo(401);
        assertThat(envoyer("DELETE", "/me/appareils/" + idTablette, acces(ici), null).statusCode()).isEqualTo(404);

        var autres = envoyer("POST", "/me/appareils/deconnexion-autres", acces(ici), null);
        assertThat(lire(autres).get("appareilsDeconnectes").asInt()).isEqualTo(1);
        assertThat(post("/auth/refresh", refresh(ancien)).statusCode()).isEqualTo(401);
        assertThat(lire(get("/me/appareils", acces(ici))).size()).isEqualTo(1);
    }

    @Test
    void unClientNePeutPasDeconnecterLAppareilDUnAutre() throws Exception {
        var moi = nouveauTelephone();
        var autre = nouveauTelephone();
        creerClient(moi);
        creerClient(autre);
        var mesJetons = connecter(moi, PIN, "Test");
        var sesJetons = connecter(autre, PIN, "Test");
        var sonAppareil = lire(get("/me/appareils", acces(sesJetons))).get(0).get("id").asString();

        assertThat(envoyer("DELETE", "/me/appareils/" + sonAppareil, acces(mesJetons), null).statusCode()).isEqualTo(404);
        assertThat(post("/auth/refresh", refresh(sesJetons)).statusCode()).isEqualTo(200);
    }

    // ---------- Suppression du compte ----------

    @Test
    void suppressionArchiveLesContratsEffaceLesVehiculesEtLibereLeNumero() throws Exception {
        var telephone = nouveauTelephone();
        var compte = creerClient(telephone);
        var jetons = connecter(telephone, PIN, "Test");
        var contrat = creerContrat(compte);
        jdbc.sql("""
                INSERT INTO souscription.objet (id, client_id, immatriculation, immatriculation_cle, annee, puissance_fiscale_cv, cree_le, modifie_le)
                VALUES (gen_random_uuid(), :c, 'DK-1234-AB', 'DK1234AB', 2018, 8, now(), now())
                """).param("c", compte).update();

        assertThat(envoyer("POST", "/me/suppression", acces(jetons), "{\"pin\":\"000000\"}").statusCode()).isEqualTo(422);
        var reponse = envoyer("POST", "/me/suppression", acces(jetons), "{\"pin\":\"" + PIN + "\"}");

        assertThat(reponse.statusCode()).isEqualTo(204);
        assertThat(jdbc.sql("SELECT archive_le IS NOT NULL FROM souscription.contrat WHERE id = :id").param("id", contrat)
                .query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("SELECT count(*) FROM souscription.objet WHERE client_id = :c").param("c", compte)
                .query(Long.class).single()).isZero();
        var ligne = jdbc.sql("SELECT statut, telephone, telephone_archive, pin_hash FROM iam.account WHERE id = :id").param("id", compte)
                .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)}).single();
        assertThat(ligne).containsExactly("SUPPRIME", null, telephone, null);
        assertThat(post("/auth/refresh", refresh(jetons)).statusCode()).isEqualTo(401);
        assertThat(get("/me", acces(jetons)).statusCode()).isEqualTo(401);
        assertThat(post("/auth/login", loginPin(telephone, PIN)).statusCode()).isEqualTo(401);
        // Le numéro est libre : un nouveau compte peut le prendre.
        assertThat(comptes.telephoneExiste(telephone)).isFalse();
    }

    @Test
    void unCompteDuBackOfficeNePeutPasEtreSupprimeDepuisLApplication() throws Exception {
        var telephone = nouveauTelephone();
        var id = comptes.creer(null, telephone, encodeur.encode(PIN), null, null);
        comptes.attribuerProfil(id, "ADMIN_OPERATEUR");
        var jetons = connecter(telephone, PIN, "Test");

        assertThat(envoyer("POST", "/me/suppression", acces(jetons), "{\"pin\":\"" + PIN + "\"}").statusCode()).isEqualTo(403);
    }

    // ---------- Outils ----------

    private UUID creerClient(String telephone) {
        var id = comptes.creer(null, telephone, encodeur.encode(PIN), null, null);
        comptes.attribuerProfil(id, "CLIENT");
        jdbc.sql("INSERT INTO iam.client (account_id, type, civilite, nom, prenom) VALUES (:a, 'PARTICULIER', 'MONSIEUR', 'Sy', 'Karim')")
                .param("a", id).update();
        return id;
    }

    private UUID creerContrat(UUID client) {
        var devis = UUID.randomUUID();
        var contrat = UUID.randomUUID();
        var cle = "DK" + ThreadLocalRandom.current().nextInt(1000, 9999) + "ZZ";
        jdbc.sql("""
                INSERT INTO souscription.devis (id, client_id, compagnie_code, compagnie_nom, vehicule, immatriculation_cle, lignes, frais,
                    duree_mois, date_debut, date_fin, prime_nette, total_frais, prime_ttc, taux_frais_operation, frais_operation,
                    total_a_payer, valide_jusqua, contrat_id, cree_le)
                VALUES (:d, :c, 'AXA', 'AXA Sénégal', '{}'::jsonb, :cle, '[]'::jsonb, '[]'::jsonb, 12, current_date, current_date + 364,
                    1000, 0, 1000, 5, 50, 1050, now(), :k, now())
                """).param("d", devis).param("c", client).param("cle", cle).param("k", contrat).update();
        jdbc.sql("""
                INSERT INTO souscription.contrat (id, numero, devis_id, client_id, immatriculation_cle, date_debut, date_fin, statut, cree_le)
                VALUES (:k, :n, :d, :c, :cle, current_date, current_date + 364, 'ACTIF', now())
                """).param("k", contrat).param("n", "W24-TEST-" + contrat.toString().substring(0, 8)).param("d", devis)
                .param("c", client).param("cle", cle).update();
        return contrat;
    }

    private JsonNode connecter(String telephone, String pin, String appareil) throws Exception {
        var r = post("/auth/login", "{\"type\":\"TELEPHONE_PIN\",\"telephone\":\"" + telephone + "\",\"pin\":\"" + pin
                + "\",\"appareil\":\"" + appareil + "\"}");
        assertThat(r.statusCode()).isEqualTo(200);
        return lire(r);
    }

    private static String acces(JsonNode jetons) {
        return jetons.get("accessToken").asString();
    }

    private static String refresh(JsonNode jetons) {
        return "{\"refreshToken\":\"" + jetons.get("refreshToken").asString() + "\"}";
    }

    private static String loginPin(String telephone, String pin) {
        return "{\"type\":\"TELEPHONE_PIN\",\"telephone\":\"" + telephone + "\",\"pin\":\"" + pin + "\"}";
    }

    private static String nouveauTelephone() {
        return "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    private HttpResponse<String> post(String chemin, String corps) throws Exception {
        return envoyer("POST", chemin, null, corps);
    }

    private HttpResponse<String> get(String chemin, String jeton) throws Exception {
        return envoyer("GET", chemin, jeton, null);
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, String corps) throws Exception {
        var requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin))
                .method(methode, corps == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(corps));
        if (corps != null) {
            requete.header("Content-Type", "application/json");
        }
        if (jeton != null) {
            requete.header("Authorization", "Bearer " + jeton);
        }
        return http.send(requete.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> reponse) {
        return json.readTree(reponse.body());
    }
}
