package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import sn.walloo.catalogue.api.Catalogue.FicheCompagnie;
import sn.walloo.common.api.Horloge;
import sn.walloo.souscription.internal.DocumentsContrat.Donnees;
import sn.walloo.souscription.internal.MessagesSouscription.Assure;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;
import sn.walloo.souscription.internal.MessagesSouscription.PaiementContrat;
import sn.walloo.souscription.internal.MessagesSouscription.ReseauVendeur;
import sn.walloo.souscription.internal.MessagesSouscription.StatutContrat;
import tools.jackson.databind.json.JsonMapper;

class AttestationPdfTest {

    static final Horloge HORLOGE = Horloge.fixe(Instant.parse("2026-11-30T10:00:00Z"), ZoneId.of("Africa/Dakar"));
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void attestationSurLeModeleAvecLesInformationsDuContrat() throws Exception {
        var pdf = new AttestationPdf(true, HORLOGE).generer(donnees("Aïssatou", "N’Diaye", logoPng()));
        try (var doc = Loader.loadPDF(pdf)) {
            assertThat(doc.getNumberOfPages()).isEqualTo(1);
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("ATTESTATION", "D'ASSURANCE", "AUTOMOBILE", "DK-1234-AB", "VÉHICULE PARTICULIER", "NISSAN",
                    "AÏSSATOU N'DIAYE", "ROGUE", "W24-AUTO-2026-000001", "01/12/2026", "31/05/2027",
                    "Avenue Fadiga, Dakar", "+221 33 800 00 00", "contact@exemple.sn", "7 CV",
                    "DATE SOUSCRIPTION", "30/11/2026 à 10:00", "Expire le", "Responsabilité civile", "51 250 FCFA",
                    "DÉMONSTRATION", "Émise le 30/11/2026");
            assertThat(texte).doesNotContain("Vol");
        }
    }

    @Test
    void numeroEtCleDeLAssureurVidesTantQuIlsNeSontPasTransmis() throws Exception {
        try (var doc = Loader.loadPDF(new AttestationPdf(true, HORLOGE).generer(donnees("A", "B", null)))) {
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("Délivré par l'assureur", "QR code", "délivré par l'assureur");
        }
        var avecNumeros = donnees("A", "B", null);
        avecNumeros = new Donnees(avecNumeros.contrat(), avecNumeros.compagnie(), "Nissan", "Rogue", null, null,
                avecNumeros.souscritLe(), "SN013AT6KIL", "4744179211947562002");
        try (var doc = Loader.loadPDF(new AttestationPdf(true, HORLOGE).generer(avecNumeros))) {
            assertThat(new PDFTextStripper().getText(doc)).contains("SN013AT6KIL", "4744179211947562002")
                    .doesNotContain("Délivré par l'assureur");
        }
    }

    @Test
    void sansLogoNiCoordonneesLeNomDeLaCompagnieSuffit() throws Exception {
        var d = donnees("", "", "pas une image".getBytes());
        d = new Donnees(d.contrat(), new FicheCompagnie("AXA", "Axa Senegal", null, null, null, "pas une image".getBytes()),
                null, null, null, null, d.souscritLe(), null, null);
        try (var doc = Loader.loadPDF(new AttestationPdf(false, HORLOGE).generer(d))) {
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("Axa Senegal", "W24-AUTO-2026-000001", "+221771234567").doesNotContain("DÉMONSTRATION");
        }
    }

    @Test
    void vehiculeSansPlaqueIdentifieParSonChassis() throws Exception {
        try (var doc = Loader.loadPDF(new AttestationPdf(true, HORLOGE).generer(donnees("A", "B", null, "VF1RFB00X12345678")))) {
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("N° CHÂSSIS", "Châssis :", "VF1RFB00X12345678").doesNotContain("N° IMM", "N° d'imm");
        }
    }

    @Test
    void montantsGroupesParMilliers() {
        assertThat(DessinPdf.montant(1_234_567)).isEqualTo("1 234 567 FCFA");
        assertThat(DessinPdf.montant(0)).isEqualTo("0 FCFA");
    }

    static Donnees donnees(String prenom, String nom, byte[] logo) {
        return donnees(prenom, nom, logo, "DK-1234-AB");
    }

    static Donnees donnees(String prenom, String nom, byte[] logo, String immatriculation) {
        var vehicule = JSON.readTree("""
                {"categorie":1,"energie":"HYBRIDE_DIESEL","puissanceFiscaleCv":7,"remorque":false,"nombrePlaces":5,
                 "valeurNeuve":8000000,"valeurDeclaree":5000000,"immatriculation":"%s","annee":2018}""".formatted(immatriculation));
        var lignes = JSON.readTree("""
                [{"garantie":{"code":"RC","libelle":"Responsabilité civile"},"statut":"ACCORDEE","montant":40271},
                 {"garantie":{"code":"VOL","libelle":"Vol"},"statut":"NON_DISPONIBLE"}]""");
        var paye = Instant.parse("2026-11-30T10:00:00Z");
        var contrat = new Contrat(UUID.randomUUID(), "W24-AUTO-2026-000001", StatutContrat.ACTIF, new Compagnie("AXA", "Axa Senegal"),
                vehicule, lignes, LocalDate.of(2026, 12, 1), LocalDate.of(2027, 5, 31), 51_250, new Assure(prenom, nom, "+221771234567"),
                new ReseauVendeur("RES0011", "Station Liberté 6"), true, paye, new PaiementContrat("WAVE", paye), 49_250, 2_000, null, null);
        var fiche = new FicheCompagnie("AXA", "Axa Senegal", "Avenue Fadiga, Dakar", "+221 33 800 00 00", "contact@exemple.sn", logo);
        return new Donnees(contrat, fiche, "Nissan", "Rogue", LocalDate.of(2027, 6, 20), "Alpha Distribution", paye, null, null);
    }

    static byte[] logoPng() throws Exception {
        var image = new BufferedImage(120, 40, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, 120, 40);
        g.setColor(Color.BLUE);
        g.fillOval(4, 4, 32, 32);
        g.dispose();
        var sortie = new ByteArrayOutputStream();
        ImageIO.write(image, "png", sortie);
        return sortie.toByteArray();
    }
}
