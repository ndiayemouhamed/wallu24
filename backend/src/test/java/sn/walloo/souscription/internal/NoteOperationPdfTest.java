package sn.walloo.souscription.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static sn.walloo.souscription.internal.AttestationPdfTest.HORLOGE;
import static sn.walloo.souscription.internal.AttestationPdfTest.donnees;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

class NoteOperationPdfTest {

    @Test
    void noteRecapitulantLaVenteLeContratEtLesGaranties() throws Exception {
        var pdf = new NoteOperationPdf(true, HORLOGE).generer(donnees("Aïssatou", "Diop", AttestationPdfTest.logoPng()));
        try (var doc = Loader.loadPDF(pdf)) {
            assertThat(doc.getNumberOfPages()).isEqualTo(1);
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("NOTE D'OPÉRATION D'ASSURANCE", "SOUSCRIPTION (AFN)", "Alpha Distribution",
                    "RES0011 - Station Liberté 6", "30/11/2026 à 10h00", "Wave", "SÉNÉGAL",
                    "CONTRAT D'ASSURANCE", "Automobile", "CAT1 - Véhicule particulier", "W24-AUTO-2026-000001",
                    "Aïssatou Diop", "+221771234567", "OBJET ASSURÉ", "Nissan - ROGUE", "DK-1234-AB", "7 CV", "Hybride (gazole)",
                    "2018", "20/06/2027", "5 000 000 FCFA",
                    "RISQUES COUVERTS", "Responsabilité civile", "40 271 FCFA",
                    "Du : 01/12/2026 à 00h00", "Au : 31/05/2027 à 23h59", "51 250 FCFA",
                    "article 13 du Code CIMA", "DÉMONSTRATION", "contactez Axa Senegal au +221 33 800 00 00");
            assertThat(texte).doesNotContain("Vol");
        }
    }

    @Test
    void sansDemonstrationNiCoordonnees() throws Exception {
        var d = donnees("", "", null);
        d = new DocumentsContrat.Donnees(d.contrat(),
                new sn.walloo.catalogue.api.Catalogue.FicheCompagnie("AXA", "Axa Senegal", null, null, null, null),
                null, null, null, null, d.souscritLe(), null, null);
        try (var doc = Loader.loadPDF(new NoteOperationPdf(false, HORLOGE).generer(d))) {
            var texte = new PDFTextStripper().getText(doc);
            assertThat(texte).contains("Axa Senegal", "Retrouvez votre attestation", "depuis l'application Walloo24")
                    .doesNotContain("DÉMONSTRATION");
        }
    }
}
