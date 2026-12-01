package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.Horloge;
import sn.walloo.souscription.internal.MessagesSouscription.Assure;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;
import sn.walloo.souscription.internal.MessagesSouscription.StatutContrat;
import tools.jackson.databind.json.JsonMapper;

class AttestationPdfTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final Horloge horloge = Horloge.fixe(Instant.parse("2026-11-30T10:00:00Z"), ZoneId.of("Africa/Dakar"));

    @Test
    void attestationLisibleAvecLesInformationsDuContrat() throws Exception {
        var pdf = new AttestationPdf(true, horloge).generer(contrat("Aïssatou", "N’Diaye"));
        try (var doc = Loader.loadPDF(pdf)) {
            assertThat(doc.getNumberOfPages()).isEqualTo(1);
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("Attestation d'assurance automobile", "W24-AUTO-2026-000001", "Du 01/12/2026 au 31/05/2027 inclus",
                    "Aïssatou N'Diaye", "+221771234567", "DK-1234-AB", "Hybride (gazole)", "Axa Senegal",
                    "Responsabilité civile", "40 271 FCFA", "51 250 FCFA", "DÉMONSTRATION", "Émise le 30/11/2026");
        }
    }

    @Test
    void sansMentionDeDemonstrationEnProduction() throws Exception {
        try (var doc = Loader.loadPDF(new AttestationPdf(false, horloge).generer(contrat("", "")))) {
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).doesNotContain("DÉMONSTRATION").contains("W24-AUTO-2026-000001");
        }
    }

    @Test
    void montantsGroupesParMilliers() {
        assertThat(AttestationPdf.montant(1_234_567)).isEqualTo("1 234 567 FCFA");
        assertThat(AttestationPdf.montant(0)).isEqualTo("0 FCFA");
    }

    private Contrat contrat(String prenom, String nom) {
        var vehicule = json.readTree("""
                {"categorie":1,"energie":"HYBRIDE_DIESEL","puissanceFiscaleCv":7,"remorque":false,"nombrePlaces":5,
                 "valeurNeuve":8000000,"valeurDeclaree":5000000,"immatriculation":"DK-1234-AB","annee":2018}""");
        var lignes = json.readTree("""
                [{"garantie":{"code":"RC","libelle":"Responsabilité civile"},"statut":"ACCORDEE","montant":40271},
                 {"garantie":{"code":"VOL","libelle":"Vol"},"statut":"NON_DISPONIBLE"}]""");
        return new Contrat(UUID.randomUUID(), "W24-AUTO-2026-000001", StatutContrat.ACTIF, new Compagnie("AXA", "Axa Senegal"), vehicule,
                lignes, LocalDate.of(2026, 12, 1), LocalDate.of(2027, 5, 31), 51_250, new Assure(prenom, nom, "+221771234567"), null,
                true, Instant.parse("2026-11-30T10:00:00Z"), null, null);
    }
}
