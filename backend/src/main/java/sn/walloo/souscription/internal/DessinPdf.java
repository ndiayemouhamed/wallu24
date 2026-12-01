package sn.walloo.souscription.internal;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;

/**
 * Primitives de dessin communes aux documents du contrat (attestation, note d'opération) : une page
 * A4, coordonnées comptées depuis le <b>haut</b> de la page (plus simple pour suivre une maquette).
 */
abstract class DessinPdf {

    static final PDType1Font NORMAL = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    static final PDType1Font GRAS = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);

    protected PDDocument doc;
    protected PDPageContentStream s;
    protected float largeur;
    protected float hauteur;

    /** Dessine la page ; {@code titre} va dans les propriétés du PDF. */
    protected byte[] page(String titre) {
        try (var d = new PDDocument(); var sortie = new ByteArrayOutputStream()) {
            var p = new PDPage(PDRectangle.A4);
            d.addPage(p);
            d.getDocumentInformation().setTitle(titre);
            d.getDocumentInformation().setAuthor("Walloo24");
            this.doc = d;
            this.largeur = p.getMediaBox().getWidth();
            this.hauteur = p.getMediaBox().getHeight();
            try (var flux = new PDPageContentStream(d, p)) {
                this.s = flux;
                dessiner();
            }
            d.save(sortie);
            return sortie.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            this.doc = null;
            this.s = null;
        }
    }

    protected abstract void dessiner() throws IOException;

    // ---------- Texte ----------

    /** {@code haut} : position de la ligne de base, depuis le haut de la page. */
    protected void texte(PDType1Font police, float taille, float x, float haut, Color couleur, String t) throws IOException {
        s.beginText();
        s.setFont(police, taille);
        s.setNonStrokingColor(couleur);
        s.newLineAtOffset(x, hauteur - haut);
        s.showText(encodable(police, t));
        s.endText();
    }

    /** Texte aligné à droite sur {@code xDroite}. */
    protected void texteDroite(PDType1Font police, float taille, float xDroite, float haut, Color couleur, String t) throws IOException {
        texte(police, taille, xDroite - largeurTexte(police, taille, t), haut, couleur, t);
    }

    /** Texte centré sur {@code xCentre}. */
    protected void texteCentre(PDType1Font police, float taille, float xCentre, float haut, Color couleur, String t) throws IOException {
        texte(police, taille, xCentre - largeurTexte(police, taille, t) / 2, haut, couleur, t);
    }

    /** Texte réduit si besoin pour tenir dans {@code max} points (jusqu'à 60 % de la taille). */
    protected void texteAjuste(PDType1Font police, float taille, float x, float haut, float max, Color couleur, String t) throws IOException {
        var tl = taille;
        while (tl > taille * 0.6f && largeurTexte(police, tl, t) > max) {
            tl -= 0.5f;
        }
        texte(police, tl, x, haut, couleur, t);
    }

    protected static float largeurTexte(PDType1Font police, float taille, String t) {
        try {
            return police.getStringWidth(encodable(police, t)) / 1000 * taille;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    protected static List<String> decouper(String t, PDType1Font police, float taille, float max) {
        var lignes = new ArrayList<String>();
        var courante = new StringBuilder();
        for (var mot : t.split(" ")) {
            var essai = courante.isEmpty() ? mot : courante + " " + mot;
            if (largeurTexte(police, taille, essai) > max && !courante.isEmpty()) {
                lignes.add(courante.toString());
                courante = new StringBuilder(mot);
            } else {
                courante = new StringBuilder(essai);
            }
        }
        lignes.add(courante.toString());
        return lignes;
    }

    // ---------- Formes ----------

    /** Rectangle plein ; {@code haut} : bord supérieur depuis le haut de la page. */
    protected void rectangle(float x, float haut, float l, float h, Color fond) throws IOException {
        s.setNonStrokingColor(fond);
        s.addRect(x, hauteur - haut - h, l, h);
        s.fill();
    }

    protected void cadre(float x, float haut, float l, float h, Color trait, float epaisseur) throws IOException {
        s.setStrokingColor(trait);
        s.setLineWidth(epaisseur);
        s.addRect(x, hauteur - haut - h, l, h);
        s.stroke();
    }

    /** Rectangle à coins arrondis, rempli ({@code fond}) et/ou bordé ({@code bord}). */
    protected void arrondi(float x, float haut, float l, float h, float r, Color fond, Color bord) throws IOException {
        cheminArrondi(x, hauteur - haut - h, l, h, r, r, r, r);
        peindre(fond, bord);
    }

    /** Comme {@link #arrondi}, avec un rayon par coin (haut-gauche, haut-droit, bas-droit, bas-gauche). */
    protected void arrondi(float x, float haut, float l, float h, float hg, float hd, float bd, float bg, Color fond, Color bord)
            throws IOException {
        cheminArrondi(x, hauteur - haut - h, l, h, hg, hd, bd, bg);
        peindre(fond, bord);
    }

    private void peindre(Color fond, Color bord) throws IOException {
        if (fond != null) {
            s.setNonStrokingColor(fond);
        }
        if (bord != null) {
            s.setStrokingColor(bord);
            s.setLineWidth(0.8f);
        }
        if (fond != null && bord != null) {
            s.fillAndStroke();
        } else if (fond != null) {
            s.fill();
        } else {
            s.stroke();
        }
    }

    private void cheminArrondi(float x, float y, float l, float h, float hg, float hd, float bd, float bg) throws IOException {
        final float k = 0.5523f;   // approximation du quart de cercle par une courbe de Bézier
        s.moveTo(x + bg, y);
        s.lineTo(x + l - bd, y);
        s.curveTo(x + l - bd + bd * k, y, x + l, y + bd - bd * k, x + l, y + bd);
        s.lineTo(x + l, y + h - hd);
        s.curveTo(x + l, y + h - hd + hd * k, x + l - hd + hd * k, y + h, x + l - hd, y + h);
        s.lineTo(x + hg, y + h);
        s.curveTo(x + hg - hg * k, y + h, x, y + h - hg + hg * k, x, y + h - hg);
        s.lineTo(x, y + bg);
        s.curveTo(x, y + bg - bg * k, x + bg - bg * k, y, x + bg, y);
        s.closePath();
    }

    protected void trait(float x1, float haut1, float x2, float haut2, Color couleur, float epaisseur) throws IOException {
        s.setStrokingColor(couleur);
        s.setLineWidth(epaisseur);
        s.moveTo(x1, hauteur - haut1);
        s.lineTo(x2, hauteur - haut2);
        s.stroke();
    }

    protected void pointilles(float x1, float haut, float x2, Color couleur) throws IOException {
        s.setLineDashPattern(new float[] {1.2f, 1.6f}, 0);
        trait(x1, haut, x2, haut, couleur, 0.7f);
        s.setLineDashPattern(new float[] {}, 0);
    }

    protected void cadrePointille(float x, float haut, float l, float h, Color couleur) throws IOException {
        s.setLineDashPattern(new float[] {3, 2.5f}, 0);
        cadre(x, haut, l, h, couleur, 0.8f);
        s.setLineDashPattern(new float[] {}, 0);
    }

    /** Courbe décorative (filigrane) d'un bord à l'autre, depuis le haut de la page. */
    protected void vague(float haut0, float haut1, float haut2, float haut3, float xDebut, float xFin, Color couleur) throws IOException {
        var tiers = (xFin - xDebut) / 3;
        s.setStrokingColor(couleur);
        s.setLineWidth(0.5f);
        s.moveTo(xDebut, hauteur - haut0);
        s.curveTo(xDebut + tiers, hauteur - haut1, xDebut + 2 * tiers, hauteur - haut2, xFin, hauteur - haut3);
        s.stroke();
    }

    // ---------- Images ----------

    /**
     * Logo (PNG ou JPEG) inscrit dans la boîte, centré verticalement, aligné à gauche ou centré.
     * Renvoie faux si l'image est absente ou illisible (l'appelant écrit alors le nom).
     */
    protected boolean logo(byte[] image, float x, float haut, float lMax, float hMax, boolean centre) throws IOException {
        if (image == null || image.length == 0) {
            return false;
        }
        PDImageXObject img;
        try {
            img = PDImageXObject.createFromByteArray(doc, image, "logo");
        } catch (IOException | IllegalArgumentException e) {
            return false;
        }
        var echelle = Math.min(lMax / img.getWidth(), hMax / img.getHeight());
        var l = img.getWidth() * echelle;
        var h = img.getHeight() * echelle;
        var x0 = centre ? x + (lMax - l) / 2 : x;
        s.drawImage(img, x0, hauteur - haut - (hMax + h) / 2, l, h);
        return true;
    }

    // ---------- Formats ----------

    /** Les polices standard ne couvrent que WinAnsi : tout autre caractère est remplacé. */
    static String encodable(PDType1Font police, String t) {
        var sb = new StringBuilder();
        for (var c : (t == null ? "" : t).replace(' ', ' ').replace(' ', ' ').replace('’', '\'').toCharArray()) {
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

    static String vide(String v) {
        return v == null || v.isBlank() ? "-" : v;
    }
}
