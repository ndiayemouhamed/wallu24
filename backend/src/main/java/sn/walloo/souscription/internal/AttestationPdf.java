package sn.walloo.souscription.internal;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.Horloge;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;
import tools.jackson.databind.JsonNode;

/**
 * Attestation d'assurance automobile en PDF (L2-T6), une page A4. Tant que les données du
 * catalogue et les paiements sont fictifs, elle porte la mention « démonstration, sans valeur »
 * ({@code walloo.attestation.demonstration}, vrai par défaut).
 */
@Component
class AttestationPdf {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Color ENCRE = new Color(0x1B, 0x23, 0x33);
    private static final Color GRIS = new Color(0x5B, 0x64, 0x72);
    private static final Color TRAIT = new Color(0xD9, 0xDE, 0xE5);
    private static final Color MARQUE = new Color(0x0B, 0x7A, 0x5C);
    private static final Color ALERTE = new Color(0xB4, 0x23, 0x18);
    private static final float MARGE = 56;

    private final boolean demonstration;
    private final Horloge horloge;

    AttestationPdf(@Value("${walloo.attestation.demonstration:true}") boolean demonstration, Horloge horloge) {
        this.demonstration = demonstration;
        this.horloge = horloge;
    }

    byte[] generer(Contrat c) {
        try (var doc = new PDDocument(); var sortie = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.A4);
            doc.addPage(page);
            var info = doc.getDocumentInformation();
            info.setTitle("Attestation d'assurance " + c.numero());
            info.setAuthor("Walloo24");
            try (var s = new PDPageContentStream(doc, page)) {
                new Dessin(s, page.getMediaBox()).attestation(c);
            }
            doc.save(sortie);
            return sortie.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private final class Dessin {

        private final PDType1Font normal = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
        private final PDType1Font gras = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
        private final PDPageContentStream s;
        private final float largeur;
        private final float hauteur;
        private float y;

        Dessin(PDPageContentStream s, PDRectangle format) {
            this.s = s;
            this.largeur = format.getWidth();
            this.hauteur = format.getHeight();
            this.y = hauteur - MARGE;
        }

        void attestation(Contrat c) throws IOException {
            texte(gras, 20, MARGE, y, MARQUE, "WALLOO24");
            texteDroite(normal, 9, y + 4, GRIS, "Émise le " + DATE.format(horloge.aujourdhui()));
            y -= 34;
            texte(gras, 17, MARGE, y, ENCRE, "Attestation d'assurance automobile");
            y -= 20;
            texte(normal, 11, MARGE, y, GRIS, "Contrat n° " + c.numero());
            y -= 14;
            if (demonstration) {
                y -= 8;
                rectangle(MARGE, y - 26, largeur - 2 * MARGE, 30, new Color(0xFD, 0xEC, 0xEA));
                texte(gras, 10, MARGE + 10, y - 15, ALERTE, "DOCUMENT DE DÉMONSTRATION : sans valeur d'assurance (tarifs et paiement fictifs).");
                y -= 34;
            }
            y -= 10;
            bandeauPeriode(c.dateDebut(), c.dateFin());

            section("Assuré");
            var nom = (c.assure().prenom() + " " + c.assure().nom()).strip();
            champ("Nom", nom.isEmpty() ? "-" : nom);
            champ("Téléphone", c.assure().telephone());

            section("Véhicule assuré");
            var v = c.vehicule();
            champ("Immatriculation / châssis", txt(v, "immatriculation"));
            champ("Catégorie", "Catégorie " + txt(v, "categorie"));
            champ("Énergie", energie(txt(v, "energie")));
            champ("Puissance fiscale", txt(v, "puissanceFiscaleCv") + " CV");
            champ("Places", txt(v, "nombrePlaces"));
            champ("Année", txt(v, "annee"));
            champ("Remorque", v.path("remorque").asBoolean() ? "Oui" : "Non");

            section("Assureur");
            champ("Compagnie", c.compagnie().nom());

            section("Garanties souscrites");
            for (var l : c.lignes()) {
                if ("ACCORDEE".equals(l.path("statut").asString())) {
                    ligneMontant(l.path("garantie").path("libelle").asString(), l.path("montant").asLong());
                }
            }
            y -= 6;
            trait(y + 10);
            texte(gras, 11, MARGE, y - 4, ENCRE, "Total payé (frais compris)");
            texteDroite(gras, 11, y - 4, ENCRE, montant(c.totalPaye()));
            y -= 30;

            var piedY = MARGE + 30;
            trait(piedY + 16);
            for (var ligne : decouper("Cette attestation vaut présomption d'assurance pendant la période indiquée, sous réserve du paiement "
                    + "de la prime. Elle peut être vérifiée auprès de Walloo24 avec le numéro du contrat.", normal, 8.5f, largeur - 2 * MARGE)) {
                texte(normal, 8.5f, MARGE, piedY, GRIS, ligne);
                piedY -= 11;
            }
        }

        private void bandeauPeriode(LocalDate debut, LocalDate fin) throws IOException {
            rectangle(MARGE, y - 42, largeur - 2 * MARGE, 46, new Color(0xE8, 0xF4, 0xEF));
            texte(normal, 9, MARGE + 12, y - 14, GRIS, "PÉRIODE DE VALIDITÉ");
            texte(gras, 14, MARGE + 12, y - 32, ENCRE, "Du " + DATE.format(debut) + " au " + DATE.format(fin) + " inclus");
            y -= 58;
        }

        private void section(String titre) throws IOException {
            y -= 14;
            texte(gras, 11, MARGE, y, MARQUE, titre.toUpperCase(java.util.Locale.FRENCH));
            y -= 6;
            trait(y);
            y -= 16;
        }

        private void champ(String libelle, String valeur) throws IOException {
            texte(normal, 10, MARGE, y, GRIS, libelle);
            texte(gras, 10, MARGE + 170, y, ENCRE, valeur);
            y -= 16;
        }

        private void ligneMontant(String libelle, long montant) throws IOException {
            texte(normal, 10, MARGE, y, ENCRE, libelle);
            texteDroite(normal, 10, y, ENCRE, montant(montant));
            y -= 16;
        }

        private void trait(float hauteurTrait) throws IOException {
            s.setStrokingColor(TRAIT);
            s.setLineWidth(0.8f);
            s.moveTo(MARGE, hauteurTrait);
            s.lineTo(largeur - MARGE, hauteurTrait);
            s.stroke();
        }

        private void rectangle(float x, float yBas, float l, float h, Color fond) throws IOException {
            s.setNonStrokingColor(fond);
            s.addRect(x, yBas, l, h);
            s.fill();
        }

        private void texte(PDType1Font police, float taille, float x, float yTexte, Color couleur, String t) throws IOException {
            s.beginText();
            s.setFont(police, taille);
            s.setNonStrokingColor(couleur);
            s.newLineAtOffset(x, yTexte);
            s.showText(encodable(police, t));
            s.endText();
        }

        private void texteDroite(PDType1Font police, float taille, float yTexte, Color couleur, String t) throws IOException {
            var propre = encodable(police, t);
            texte(police, taille, largeur - MARGE - police.getStringWidth(propre) / 1000 * taille, yTexte, couleur, propre);
        }

        private List<String> decouper(String t, PDType1Font police, float taille, float max) throws IOException {
            var lignes = new ArrayList<String>();
            var courante = new StringBuilder();
            for (var mot : t.split(" ")) {
                var essai = courante.isEmpty() ? mot : courante + " " + mot;
                if (police.getStringWidth(encodable(police, essai)) / 1000 * taille > max && !courante.isEmpty()) {
                    lignes.add(courante.toString());
                    courante = new StringBuilder(mot);
                } else {
                    courante = new StringBuilder(essai);
                }
            }
            lignes.add(courante.toString());
            return lignes;
        }
    }

    /** Les polices standard ne couvrent que WinAnsi : tout autre caractère est remplacé. */
    static String encodable(PDType1Font police, String t) {
        var sb = new StringBuilder();
        for (var c : (t == null ? "" : t).replace(' ', ' ').replace('’', '\'').toCharArray()) {
            try {
                police.encode(String.valueOf(c));
                sb.append(c);
            } catch (IllegalArgumentException | IOException e) {
                sb.append('?');
            }
        }
        return sb.toString();
    }

    static String montant(long fcfa) {
        var chiffres = Long.toString(fcfa);
        var sb = new StringBuilder();
        for (int i = 0; i < chiffres.length(); i++) {
            if (i > 0 && (chiffres.length() - i) % 3 == 0) {
                sb.append(' ');
            }
            sb.append(chiffres.charAt(i));
        }
        return sb + " FCFA";
    }

    private static String txt(JsonNode n, String champ) {
        var v = n.path(champ);
        return v.isMissingNode() || v.isNull() ? "-" : v.asString();
    }

    private static String energie(String code) {
        return switch (code) {
            case "ESSENCE" -> "Essence";
            case "DIESEL" -> "Gazole";
            case "ELECTRIQUE" -> "Électrique";
            case "HYBRIDE_ESSENCE" -> "Hybride (essence)";
            case "HYBRIDE_DIESEL" -> "Hybride (gazole)";
            default -> code;
        };
    }
}
