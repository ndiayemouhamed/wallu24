package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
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
import sn.walloo.souscription.api.Souscriptions;
import sn.walloo.support.Plaques;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Codes promo (pourcentage des frais d'opération, validité, une utilisation par client, plafond,
 * pas de cumul) et parrainage (récompense du parrain à la première souscription payée du filleul).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class CodesPromoIT {

    private static final String PIN = "482915";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;
    @Autowired Souscriptions souscriptions;

    private final HttpClient http = HttpClient.newHttpClient();
    private final LocalDate aujourdhui = LocalDate.now(ZoneId.of("Africa/Dakar"));
    private String plateforme;

    record Client(UUID id, String jeton) {}

    @BeforeAll
    void preparer() throws Exception {
        plateforme = jeton(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1")));
    }

    @Test
    void codePromoReduitLesFraisDOperationUneFoisParClient() throws Exception {
        var code = "RENTREE" + suffixe();
        var cree = envoyer("POST", "/contenus/codes-promo", plateforme, saisie(code, 20, aujourdhui.minusDays(1), aujourdhui.plusDays(10), null, true, null));
        assertThat(cree.statusCode()).as(cree.body()).isEqualTo(201);

        var client = nouveauClient("Awa");
        var ajout = envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", code.toLowerCase()));
        assertThat(ajout.statusCode()).as(ajout.body()).isEqualTo(201);
        assertThat(lire(ajout).get("type").asString()).isEqualTo("PROMO");
        assertThat(envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", code)).statusCode()).isEqualTo(409);

        var devis = lire(envoyer("POST", "/souscriptions/devis", client.jeton(), demande()));
        var frais = devis.get("fraisOperation").get("montant").asLong();
        var remise = devis.get("remise");
        assertThat(remise.get("code").asString()).isEqualTo(code);
        assertThat(remise.get("montant").asLong()).isEqualTo(Math.round(frais * 0.20));
        assertThat(devis.get("totalAPayer").asLong()).isEqualTo(devis.get("primeTtc").asLong() + frais - remise.get("montant").asLong());

        payer(client.id(), UUID.fromString(devis.get("id").asString()));
        var codes = lire(envoyer("GET", "/me/codes-promo", client.jeton(), null));
        assertThat(codes.get(0).get("statut").asString()).isEqualTo("UTILISE");

        // Une seule utilisation : le devis suivant n'a plus de remise.
        var suivant = lire(envoyer("POST", "/souscriptions/devis", client.jeton(), demande()));
        assertThat(suivant.get("remise").isNull()).isTrue();

        var liste = lire(envoyer("GET", "/contenus/codes-promo", plateforme, null));
        var ligne = trouver(liste, code);
        assertThat(ligne.get("ajouts").asInt()).isEqualTo(1);
        assertThat(ligne.get("utilisations").asInt()).isEqualTo(1);
    }

    @Test
    void codesRefusesExpireAVenirEpuiseEtPasDeCumul() throws Exception {
        var expire = "VIEUX" + suffixe();
        var avenir = "NOEL" + suffixe();
        var unique = "UNIQUE" + suffixe();
        var petit = "PETIT" + suffixe();
        var grand = "GRAND" + suffixe();
        envoyer("POST", "/contenus/codes-promo", plateforme, saisie(expire, 10, aujourdhui.minusDays(10), aujourdhui.minusDays(1), null, true, null));
        envoyer("POST", "/contenus/codes-promo", plateforme, saisie(avenir, 10, aujourdhui.plusDays(5), aujourdhui.plusDays(9), null, true, null));
        envoyer("POST", "/contenus/codes-promo", plateforme, saisie(unique, 10, aujourdhui, aujourdhui.plusDays(9), 1, true, null));
        envoyer("POST", "/contenus/codes-promo", plateforme, saisie(petit, 10, aujourdhui, aujourdhui.plusDays(9), null, true, null));
        envoyer("POST", "/contenus/codes-promo", plateforme, saisie(grand, 40, aujourdhui, aujourdhui.plusDays(9), null, true, null));

        var client = nouveauClient("Moussa");
        assertThat(code(envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", "INCONNU" + suffixe())))).isEqualTo("CODE_PROMO_INVALIDE");
        var vieux = envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", expire));
        assertThat(lire(vieux).get("detail").asString()).contains("expiré");
        assertThat(lire(envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", avenir))).get("detail").asString()).contains("à partir du");

        // Plafond atteint par un autre client.
        var premier = nouveauClient("Fatou");
        envoyer("POST", "/me/codes-promo", premier.jeton(), Map.of("code", unique));
        payer(premier.id(), UUID.fromString(lire(envoyer("POST", "/souscriptions/devis", premier.jeton(), demande())).get("id").asString()));
        assertThat(lire(envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", unique))).get("detail").asString()).contains("plus disponible");

        // Deux codes ajoutés : un seul s'applique, le plus avantageux.
        envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", petit));
        envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", grand));
        var devis = lire(envoyer("POST", "/souscriptions/devis", client.jeton(), demande()));
        assertThat(devis.get("remise").get("code").asString()).isEqualTo(grand);
        assertThat(devis.get("remise").get("pourcentage").asInt()).isEqualTo(40);
    }

    @Test
    void parrainRecompenseALaPremiereSouscriptionPayeeDuFilleul() throws Exception {
        assertThat(envoyer("PUT", "/contenus/parrainage", plateforme, Map.of("pourcentage", 30, "validiteJours", 60)).statusCode()).isEqualTo(200);
        var parrain = nouveauClient("Karim");
        var parrainage = lire(envoyer("GET", "/me/parrainage", parrain.jeton(), null));
        var code = parrainage.get("code").asString();
        assertThat(code).startsWith("KARIM");
        assertThat(lire(envoyer("GET", "/me/parrainage", parrain.jeton(), null)).get("code").asString()).isEqualTo(code);
        assertThat(lire(envoyer("POST", "/me/codes-promo", parrain.jeton(), Map.of("code", code))).get("detail").asString()).contains("propre code");

        var filleul = nouveauClient("Awa");
        var ajout = lire(envoyer("POST", "/me/codes-promo", filleul.jeton(), Map.of("code", code)));
        assertThat(ajout.get("type").asString()).isEqualTo("PARRAINAGE");
        assertThat(ajout.get("message").asString()).contains("Karim");
        assertThat(lire(envoyer("POST", "/me/codes-promo", filleul.jeton(), Map.of("code", code))).get("detail").asString()).contains("déjà un parrain");

        var filleuls = lire(envoyer("GET", "/me/parrainage", parrain.jeton(), null)).get("filleuls");
        assertThat(filleuls.get(0).get("prenom").asString()).isEqualTo("Awa");
        assertThat(filleuls.get(0).get("statut").asString()).isEqualTo("INSCRIT");

        payer(filleul.id(), UUID.fromString(lire(envoyer("POST", "/souscriptions/devis", filleul.jeton(), demande())).get("id").asString()));

        assertThat(lire(envoyer("GET", "/me/parrainage", parrain.jeton(), null)).get("filleuls").get(0).get("statut").asString()).isEqualTo("RECOMPENSE");
        var recompense = lire(envoyer("GET", "/me/codes-promo", parrain.jeton(), null)).get(0);
        assertThat(recompense.get("code").asString()).startsWith("PARR-");
        assertThat(recompense.get("pourcentage").asInt()).isEqualTo(30);
        assertThat(recompense.get("statut").asString()).isEqualTo("DISPONIBLE");
        assertThat(recompense.get("fin").asString()).isEqualTo(aujourdhui.plusDays(60).toString());
        // Réservé au parrain.
        var autre = nouveauClient("Ibou");
        assertThat(code(envoyer("POST", "/me/codes-promo", autre.jeton(), Map.of("code", recompense.get("code").asString())))).isEqualTo("CODE_PROMO_INVALIDE");

        // Deuxième souscription du filleul : pas de seconde récompense.
        payer(filleul.id(), UUID.fromString(lire(envoyer("POST", "/souscriptions/devis", filleul.jeton(), demande())).get("id").asString()));
        assertThat(lire(envoyer("GET", "/me/codes-promo", parrain.jeton(), null)).size()).isEqualTo(1);

        // Un client qui a déjà payé ne peut plus être parrainé.
        var ancien = nouveauClient("Bineta");
        payer(ancien.id(), UUID.fromString(lire(envoyer("POST", "/souscriptions/devis", ancien.jeton(), demande())).get("id").asString()));
        assertThat(lire(envoyer("POST", "/me/codes-promo", ancien.jeton(), Map.of("code", code))).get("detail").asString()).contains("nouveaux clients");
        envoyer("PUT", "/contenus/parrainage", plateforme, Map.of("pourcentage", 50, "validiteJours", 90));
    }

    @Test
    void droitsEtModificationDuBackOffice() throws Exception {
        var client = nouveauClient("Seydou");
        assertThat(envoyer("GET", "/contenus/codes-promo", client.jeton(), null).statusCode()).isEqualTo(403);
        assertThat(envoyer("GET", "/me/codes-promo", plateforme, null).statusCode()).isEqualTo(403);

        var code = "TABASKI" + suffixe();
        var cree = lire(envoyer("POST", "/contenus/codes-promo", plateforme, saisie(code, 15, aujourdhui, aujourdhui.plusDays(5), 100, true, null)));
        assertThat(envoyer("POST", "/contenus/codes-promo", plateforme, saisie(code, 15, aujourdhui, aujourdhui.plusDays(5), null, true, null)).statusCode()).isEqualTo(409);
        var modifie = envoyer("PUT", "/contenus/codes-promo/" + code, plateforme, saisie(code, 25, aujourdhui, aujourdhui.plusDays(5), null, false, cree.get("version").asInt()));
        assertThat(modifie.statusCode()).isEqualTo(200);
        assertThat(lire(modifie).get("pourcentage").asInt()).isEqualTo(25);
        assertThat(envoyer("PUT", "/contenus/codes-promo/" + code, plateforme, saisie(code, 30, aujourdhui, aujourdhui.plusDays(5), null, false, 0)).statusCode()).isEqualTo(409);
        // Désactivé : refusé comme expiré.
        assertThat(code(envoyer("POST", "/me/codes-promo", client.jeton(), Map.of("code", code)))).isEqualTo("CODE_PROMO_INVALIDE");
    }

    // ---------- Outils ----------

    /** Paiement confirmé, comme le ferait le module paiement. */
    private void payer(UUID client, UUID devis) {
        jdbc.sql("""
                INSERT INTO souscription.contrat (id, numero, devis_id, client_id, immatriculation_cle, date_debut, date_fin, statut, cree_le)
                SELECT gen_random_uuid(), :num, id, client_id, immatriculation_cle, date_debut, date_fin, 'EN_ATTENTE_PAIEMENT', now()
                FROM souscription.devis WHERE id = :id AND client_id = :c
                """).param("num", "W24-TEST-" + suffixe()).param("id", devis).param("c", client).update();
        souscriptions.activer(devis, "WAVE");
    }

    private Client nouveauClient(String prenom) throws Exception {
        var telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        var id = jdbc.sql("INSERT INTO iam.account (telephone, pin_hash) VALUES (:t, :h) RETURNING id")
                .param("t", telephone).param("h", encodeur.encode(PIN)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'CLIENT')").param("a", id).update();
        jdbc.sql("INSERT INTO iam.client (account_id, type, civilite, nom, prenom) VALUES (:a, 'PARTICULIER', 'MONSIEUR', 'Diop', :p)")
                .param("a", id).param("p", prenom).update();
        return new Client(id, jeton(envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN))));
    }

    private Map<String, Object> demande() {
        var v = new HashMap<String, Object>();
        v.put("categorie", 1);
        v.put("energie", "ESSENCE");
        v.put("puissanceFiscaleCv", 8);
        v.put("remorque", false);
        v.put("nombrePlaces", 5);
        v.put("valeurNeuve", 9_000_000);
        v.put("valeurDeclaree", 6_000_000);
        v.put("immatriculation", Plaques.aleatoire());
        v.put("annee", 2019);
        return Map.of("vehicule", v, "garanties", List.of("RC"), "dureeMois", 12, "dateDebut", aujourdhui.plusDays(1).toString(), "compagnie", "AXA");
    }

    private static Map<String, Object> saisie(String code, int pourcentage, LocalDate debut, LocalDate fin, Integer max, boolean actif, Integer version) {
        var m = new HashMap<String, Object>();
        m.put("code", code);
        m.put("libelle", "Offre " + code);
        m.put("pourcentage", pourcentage);
        m.put("debut", debut.toString());
        m.put("fin", fin.toString());
        m.put("maxUtilisations", max);
        m.put("actif", actif);
        m.put("version", version);
        return m;
    }

    private static String suffixe() {
        return Long.toString(ThreadLocalRandom.current().nextLong(1L << 30), 36).toUpperCase();
    }

    private static JsonNode trouver(JsonNode liste, String code) {
        for (var n : liste) {
            if (n.get("code").asString().equals(code)) {
                return n;
            }
        }
        throw new AssertionError(code + " introuvable");
    }

    private String code(HttpResponse<String> r) {
        return lire(r).get("code").asString();
    }

    private String jeton(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return lire(r).get("accessToken").asString();
    }

    private HttpResponse<String> envoyer(String methode, String chemin, String jeton, Object corps) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", "application/json")
                .method(methode, corps == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps)));
        if (jeton != null) {
            b.header("Authorization", "Bearer " + jeton);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode lire(HttpResponse<String> r) {
        return json.readTree(r.body());
    }
}
