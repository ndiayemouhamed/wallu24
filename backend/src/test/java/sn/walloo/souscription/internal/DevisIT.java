package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.math.RoundingMode;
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
import sn.walloo.support.Plaques;
import sn.walloo.support.PostgresTestcontainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Critère de sortie L2-T3, de bout en bout : devis figé 30 minutes avec les frais d'opération,
 * offre incomplète refusée, véhicule déjà assuré refusé, code vendeur, droits.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class DevisIT {

    private static final String PIN = "482915";

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient jdbc;
    @Autowired PasswordEncoder encodeur;
    @Autowired JsonMapper json;

    private final HttpClient http = HttpClient.newHttpClient();
    private final String suffixe = Long.toString(ThreadLocalRandom.current().nextLong(1L << 40), 36).toUpperCase();
    private final String chiffres = "%03d".formatted(ThreadLocalRandom.current().nextInt(1_000));
    private final char serie = (char) ('A' + ThreadLocalRandom.current().nextInt(26));

    /** Plaque propre à ce test : « DK 427 MA », « DK 427 MB »… */
    private String plaque(char lettre) {
        return "DK " + chiffres + " " + serie + lettre;
    }
    private final LocalDate demain = LocalDate.now(ZoneId.of("Africa/Dakar")).plusDays(1);

    private String client;
    private String autreClient;
    private String plateforme;

    @BeforeAll
    void preparer() throws Exception {
        client = connecterClient();
        autreClient = connecterClient();
        plateforme = jeton(envoyer("POST", "/auth/login", null,
                Map.of("type", "LOGIN_MOT_DE_PASSE", "login", "admin.initial", "motDePasse", "Mot-de-passe-initial-1")));
    }

    @Test
    void devisFigeAvecLesFraisDOperationParDefaut() throws Exception {
        var r = envoyer("POST", "/souscriptions/devis", client, demande("ALLIANZ", plaque('A'), demain, null, "RC", "VOL", "BDG"));

        assertThat(r.statusCode()).isEqualTo(201);
        var d = lire(r);
        assertThat(r.headers().firstValue("Location")).hasValue("/souscriptions/devis/" + d.get("id").asString());
        assertThat(d.get("statut").asString()).isEqualTo("VALIDE");
        assertThat(d.get("compagnie").get("code").asString()).isEqualTo("ALLIANZ");
        assertThat(d.get("lignes").size()).isEqualTo(3);
        var nette = d.get("primeNette").asLong();
        assertThat(nette).isPositive();
        assertThat(d.get("primeTtc").asLong()).isEqualTo(nette + d.get("totalFrais").asLong());
        assertThat(d.get("fraisOperation").get("taux").decimalValue()).isEqualByComparingTo("5.00");
        var attendu = BigDecimal.valueOf(nette).multiply(BigDecimal.valueOf(5)).divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValue();
        assertThat(d.get("fraisOperation").get("montant").asLong()).isEqualTo(attendu);
        assertThat(d.get("totalAPayer").asLong()).isEqualTo(d.get("primeTtc").asLong() + attendu);
        assertThat(d.get("dateFin").asString()).isEqualTo(demain.plusMonths(12).minusDays(1).toString());
        assertThat(d.get("piecesRequises").toString()).isEqualTo("[\"CARTE_GRISE_RECTO\",\"CARTE_GRISE_VERSO\"]");
        assertThat(d.get("reseau").isNull()).isTrue();
        assertThat(d.get("vehicule").get("immatriculation").asString()).isEqualTo(plaque('A'));

        // Même prix que la simulation publique pour la même compagnie.
        var simulation = lire(envoyer("POST", "/simulations/auto", null, simulation(demain, "RC", "VOL", "BDG")));
        for (var offre : simulation.get("offres")) {
            if (offre.get("compagnie").get("code").asString().equals("ALLIANZ")) {
                assertThat(offre.get("totalPrime").asLong()).isEqualTo(d.get("primeTtc").asLong());
            }
        }

        var lu = lire(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), client, null));
        assertThat(lu.get("totalAPayer").asLong()).isEqualTo(d.get("totalAPayer").asLong());
        var mesDevis = lire(envoyer("GET", "/souscriptions/devis", client, null));
        assertThat(mesDevis.get(0).get("id").asString()).isEqualTo(d.get("id").asString());

        jdbc.sql("UPDATE souscription.devis SET valide_jusqua = now() - interval '1 second' WHERE id = :id")
                .param("id", UUID.fromString(d.get("id").asString())).update();
        assertThat(lire(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), client, null)).get("statut").asString())
                .isEqualTo("EXPIRE");
    }

    @Test
    void devisAvecDateDeFinLibreAuMemePrixQueLaSimulation() throws Exception {
        var fin = demain.plusMonths(3).minusDays(1).plusDays(12);
        var corps = demande("ALLIANZ", plaque('J'), demain, null, "RC", "VOL");
        corps.remove("dureeMois");
        corps.put("dateFin", fin.toString());

        var r = envoyer("POST", "/souscriptions/devis", client, corps);

        assertThat(r.statusCode()).isEqualTo(201);
        var d = lire(r);
        assertThat(d.get("dureeMois").asInt()).isEqualTo(3);
        assertThat(d.get("dureeJours").asInt()).isEqualTo(12);
        assertThat(d.get("dateFin").asString()).isEqualTo(fin.toString());

        var simulation = new HashMap<>(simulation(demain, "RC", "VOL"));
        simulation.remove("dureeMois");
        simulation.put("dateFin", fin.toString());
        for (var offre : lire(envoyer("POST", "/simulations/auto", null, simulation)).get("offres")) {
            if (offre.get("compagnie").get("code").asString().equals("ALLIANZ")) {
                assertThat(offre.get("totalPrime").asLong()).isEqualTo(d.get("primeTtc").asLong());
            }
        }
        var lu = lire(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), client, null));
        assertThat(lu.get("dureeJours").asInt()).isEqualTo(12);
    }

    @Test
    void devisDUnJour() throws Exception {
        var corps = demande("ALLIANZ", plaque('K'), demain, null, "RC");
        corps.remove("dureeMois");
        corps.put("dateFin", demain.toString());

        var r = envoyer("POST", "/souscriptions/devis", client, corps);

        assertThat(r.statusCode()).isEqualTo(201);
        var d = lire(r);
        assertThat(d.get("dureeMois").asInt()).isZero();
        assertThat(d.get("dureeJours").asInt()).isEqualTo(1);
        assertThat(d.get("dateFin").asString()).isEqualTo(demain.toString());
    }

    @Test
    void codeVendeurRattacheAuReseauEtTauxDeLOperateur() throws Exception {
        var operateur = lire(envoyer("POST", "/operateurs", plateforme, operateur())).get("id").asString();
        var code = "W24-" + suffixe;
        assertThat(envoyer("POST", "/reseaux", plateforme, reseau(operateur, code)).statusCode()).isEqualTo(201);
        assertThat(envoyer("PUT", "/operateurs/" + operateur + "/frais-operation", plateforme, Map.of("taux", 4)).statusCode()).isEqualTo(200);

        var d = lire(envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque('B'), demain, code.toLowerCase(), "RC")));
        assertThat(d.get("reseau").get("code").asString()).isEqualTo(code);
        assertThat(d.get("fraisOperation").get("taux").decimalValue()).isEqualByComparingTo("4.00");

        var inconnu = envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque('C'), demain, "INCONNU-1", "RC"));
        assertThat(inconnu.statusCode()).isEqualTo(422);
        assertThat(lire(inconnu).get("code").asString()).isEqualTo("CODE_VENDEUR_INVALIDE");
    }

    @Test
    void offreIncompleteRefusee() throws Exception {
        jdbc.sql("UPDATE catalogue.compagnie_garantie SET actif = false WHERE compagnie_code = 'NSIA' AND garantie_code = 'PJ'").update();
        try {
            var r = envoyer("POST", "/souscriptions/devis", client, demande("NSIA", plaque('D'), demain, null, "RC", "PJ"));
            assertThat(r.statusCode()).isEqualTo(422);
            assertThat(lire(r).get("code").asString()).isEqualTo("OFFRE_INCOMPLETE");
        } finally {
            jdbc.sql("UPDATE catalogue.compagnie_garantie SET actif = true WHERE compagnie_code = 'NSIA' AND garantie_code = 'PJ'").update();
        }
    }

    @Test
    void vehiculeDejaAssureSurLaPeriode() throws Exception {
        var plaque = plaque('E');
        var d = lire(envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque, demain, null, "RC")));
        jdbc.sql("""
                INSERT INTO souscription.contrat (id, numero, devis_id, client_id, immatriculation_cle, date_debut, date_fin, statut, cree_le)
                SELECT gen_random_uuid(), :num, id, client_id, immatriculation_cle, date_debut, date_fin, 'ACTIF', now()
                FROM souscription.devis WHERE id = :id
                """).param("num", "W24-TEST-" + suffixe).param("id", UUID.fromString(d.get("id").asString())).update();

        var memePeriode = envoyer("POST", "/souscriptions/devis", autreClient,
                demande("NSIA", plaque, demain.plusMonths(3), null, "RC"));
        assertThat(memePeriode.statusCode()).isEqualTo(409);
        assertThat(lire(memePeriode).get("code").asString()).isEqualTo("VEHICULE_DEJA_ASSURE");

        var apres = envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque, demain.plusMonths(12), null, "RC"));
        assertThat(apres.statusCode()).isEqualTo(201);
    }

    @Test
    @SuppressWarnings("unchecked")
    void reserveAuxClientsEtAuProprietaire() throws Exception {
        var d = lire(envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque('F'), demain, null, "RC")));
        assertThat(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), autreClient, null).statusCode()).isEqualTo(404);
        assertThat(envoyer("POST", "/souscriptions/devis", plateforme, demande("AXA", plaque('G'), demain, null, "RC")).statusCode()).isEqualTo(403);
        assertThat(envoyer("POST", "/souscriptions/devis", null, demande("AXA", plaque('H'), demain, null, "RC")).statusCode()).isEqualTo(401);
        var sansImmatriculation = demande("AXA", plaque('I'), demain, null, "RC");
        ((Map<String, Object>) sansImmatriculation.get("vehicule")).remove("immatriculation");
        var invalide = envoyer("POST", "/souscriptions/devis", client, sansImmatriculation);
        assertThat(invalide.statusCode()).isEqualTo(400);
        assertThat(lire(invalide).get("erreurs").get(0).get("champ").asString()).isEqualTo("vehicule.immatriculation");
    }

    @Test
    void piecesJustificativesDeposeesControleesEtRetirees() throws Exception {
        var d = lire(envoyer("POST", "/souscriptions/devis", client, demande("AXA", plaque('P'), demain, null, "RC")));
        var chemin = "/souscriptions/devis/" + d.get("id").asString() + "/pieces/";
        var jpeg = new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
        var pdf = "%PDF-1.7 carte grise".getBytes();

        assertThat(binaire("PUT", chemin + "CARTE_GRISE_RECTO", client, jpeg, "image/jpeg").statusCode()).isEqualTo(204);
        assertThat(binaire("PUT", chemin + "CARTE_GRISE_VERSO", client, pdf, "application/pdf").statusCode()).isEqualTo(204);
        assertThat(binaire("PUT", chemin + "CARTE_GRISE_RECTO", client, jpeg, "image/jpeg").statusCode()).isEqualTo(204); // remplace
        var deposees = lire(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), client, null)).get("piecesDeposees");
        assertThat(deposees.size()).isEqualTo(2);
        assertThat(deposees.get(0).asString()).isEqualTo("CARTE_GRISE_RECTO");

        var deguise = binaire("PUT", chemin + "PIECE_IDENTITE_RECTO", client, "pas une image".getBytes(), "image/png");
        assertThat(deguise.statusCode()).isEqualTo(415);
        assertThat(binaire("PUT", chemin + "PIECE_IDENTITE_RECTO", client, jpeg, "image/gif").statusCode()).isEqualTo(415);
        var tropLourd = new byte[5 * 1024 * 1024 + 1];
        tropLourd[0] = (byte) 0xFF; tropLourd[1] = (byte) 0xD8; tropLourd[2] = (byte) 0xFF;
        assertThat(binaire("PUT", chemin + "PIECE_IDENTITE_RECTO", client, tropLourd, "image/jpeg").statusCode()).isEqualTo(413);
        assertThat(binaire("PUT", chemin + "PIECE_IDENTITE_RECTO", autreClient, jpeg, "image/jpeg").statusCode()).isEqualTo(404);

        assertThat(envoyer("DELETE", chemin + "CARTE_GRISE_VERSO", client, null).statusCode()).isEqualTo(204);
        assertThat(lire(envoyer("GET", "/souscriptions/devis/" + d.get("id").asString(), client, null)).get("piecesDeposees").size()).isEqualTo(1);

        jdbc.sql("UPDATE souscription.devis SET valide_jusqua = now() - interval '1 second' WHERE id = :id")
                .param("id", UUID.fromString(d.get("id").asString())).update();
        var expire = binaire("PUT", chemin + "PIECE_IDENTITE_RECTO", client, jpeg, "image/jpeg");
        assertThat(expire.statusCode()).isEqualTo(422);
        assertThat(lire(expire).get("code").asString()).isEqualTo("DEVIS_EXPIRE");
    }

    // ---------- Outils ----------

    private HttpResponse<String> binaire(String methode, String chemin, String jeton, byte[] contenu, String type) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + chemin)).header("Content-Type", type)
                .header("Authorization", "Bearer " + jeton).method(methode, HttpRequest.BodyPublishers.ofByteArray(contenu)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private Map<String, Object> vehicule(String immatriculation) {
        var v = new HashMap<String, Object>();
        v.put("categorie", 1);
        v.put("energie", "ESSENCE");
        v.put("puissanceFiscaleCv", 8);
        v.put("remorque", false);
        v.put("nombrePlaces", 5);
        v.put("valeurNeuve", 9_000_000);
        v.put("valeurDeclaree", 6_000_000);
        if (immatriculation != null) {
            v.put("immatriculation", immatriculation);
        }
        v.put("annee", 2019);
        return v;
    }

    private Map<String, Object> demande(String compagnie, String immatriculation, LocalDate debut, String codeVendeur, String... garanties) {
        var m = new HashMap<String, Object>();
        m.put("vehicule", vehicule(immatriculation));
        m.put("garanties", List.of(garanties));
        m.put("dureeMois", 12);
        m.put("dateDebut", debut.toString());
        m.put("compagnie", compagnie);
        if (codeVendeur != null) {
            m.put("codeVendeur", codeVendeur);
        }
        return m;
    }

    private Map<String, Object> simulation(LocalDate debut, String... garanties) {
        var v = vehicule(null);
        v.remove("annee");
        return Map.of("vehicule", v, "garanties", List.of(garanties), "dureeMois", 12, "dateDebut", debut.toString());
    }

    private Map<String, Object> operateur() {
        var cle = "devis." + suffixe.toLowerCase();
        var m = new HashMap<String, Object>();
        m.put("nom", "Devis " + suffixe);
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
        return m;
    }

    private Map<String, Object> reseau(String operateur, String code) {
        var m = new HashMap<String, Object>();
        m.put("operateurId", operateur);
        m.put("code", code);
        m.put("nom", "Réseau " + code);
        m.put("adresse", "Rue 10");
        m.put("ville", "Thiès");
        m.put("pays", "SN");
        m.put("telephone", "+221339000000");
        m.put("email", code.toLowerCase() + "@reseau.sn");
        m.put("tauxRemuneration", 12.5);
        return m;
    }

    private String connecterClient() throws Exception {
        var telephone = "+2217" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        var id = jdbc.sql("INSERT INTO iam.account (telephone, pin_hash) VALUES (:t, :h) RETURNING id")
                .param("t", telephone).param("h", encodeur.encode(PIN)).query(UUID.class).single();
        jdbc.sql("INSERT INTO iam.account_profile (account_id, profile_code) VALUES (:a, 'CLIENT')").param("a", id).update();
        return jeton(envoyer("POST", "/auth/login", null, Map.of("type", "TELEPHONE_PIN", "telephone", telephone, "pin", PIN)));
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
