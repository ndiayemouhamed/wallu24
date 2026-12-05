package sn.walloo.souscription.internal;

import java.awt.Color;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.Horloge;
import sn.walloo.souscription.internal.DocumentsContrat.Donnees;
import tools.jackson.databind.JsonNode;

/**
 * Note d'opération d'assurance en PDF, une page A4 : récapitulatif de la souscription (vente,
 * contrat, client, véhicule, garanties, période et prime), sur le modèle des notes remises en
 * point de vente.
 *
 * <p>Les champs que Walloo24 ne gère pas encore (point de vente, vendeur, code PIN, avenant,
 * références des conditions générales, capitaux et franchises par garantie) s'affichent « - ».
 * Même mention de démonstration que l'attestation ({@code walloo.attestation.demonstration}).
 */
@Component
class NoteOperationPdf {

    private static final DateTimeFormatter HEURE = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH'h'mm");

    private static final Color FOND = new Color(0xB5, 0xF5, 0xD5);
    private static final Color BORD = new Color(0x6B, 0x3A, 0x3A);
    private static final Color ENCRE = new Color(0x14, 0x14, 0x18);
    private static final Color GRIS = new Color(0x55, 0x5B, 0x66);
    private static final Color BANDEAU = new Color(0xEE, 0xEE, 0xEE);
    private static final Color FOND_MESSAGE = new Color(0xDD, 0xDD, 0xDD);
    private static final Color ROUGE = new Color(0xB4, 0x1E, 0x1E);

    private static final float X0 = 26;
    private static final float XI = 38;       // bord gauche des encadrés
    private static final float TAILLE = 9.5f;

    private final boolean demonstration;
    private final Horloge horloge;

    NoteOperationPdf(@Value("${walloo.attestation.demonstration:true}") boolean demonstration, Horloge horloge) {
        this.demonstration = demonstration;
        this.horloge = horloge;
    }

    byte[] generer(Donnees d) {
        return new Rendu(d).page("Note d'opération " + d.contrat().numero());
    }

    private final class Rendu extends DessinPdf {

        private final Donnees d;

        Rendu(Donnees d) {
            this.d = d;
        }

        @Override
        protected void dessiner() throws IOException {
            var c = d.contrat();
            var v = c.vehicule();
            var xf = largeur - X0;              // bord droit du cadre vert
            var xd = largeur - XI;              // bord droit des encadrés
            var lignes = new ArrayList<JsonNode>();
            for (var l : c.lignes()) {
                if ("ACCORDEE".equals(l.path("statut").asString())) {
                    lignes.add(l);
                }
            }
            var pasLigne = lignes.size() > 9 ? 136f / lignes.size() : 17f;
            var hRisques = 58 + Math.max(8, Math.min(lignes.size(), 9)) * 17f;

            // Le cadre est peint d'abord ; sa hauteur est connue d'avance.
            var finMessage = 314 + hRisques + 8 + 34 + 8 + 50 + 8 + 100 + 8 + 44;
            rectangle(X0, 22, xf - X0, finMessage + 12 - 22, FOND);
            cadre(X0, 22, xf - X0, finMessage + 12 - 22, BORD, 1.2f);
            texteCentre(GRAS, 16, largeur / 2, 48, ENCRE, "NOTE D'OPÉRATION D'ASSURANCE");

            // Opération.
            encadre(62, 80);
            centreSouligne(78, "NATURE DE L'OPÉRATION", "SOUSCRIPTION (AFN)");
            var cols = new float[] {XI + 12, 222, 398};
            var largeurs = new float[] {cols[1] - cols[0] - 10, cols[2] - cols[1] - 10, xd - cols[2] - 10};
            var reseau = c.reseau() == null ? "-" : c.reseau().code() + " - " + c.reseau().nom();
            var paiement = c.paiement() == null ? "-" : moyen(c.paiement().moyen());
            String[][] op = {
                {"Opérateur", vide(d.operateur()), "Réseau", reseau, "Date/Heure", HEURE.format(d.souscritLe().atZone(horloge.fuseau()))},
                {"Pays", "SÉNÉGAL", "Pt de vente", "-", "Paiement", paiement},
                {"Ville", "-", "Vendeur", "-", "Code PIN", "-"},
            };
            for (int r = 0; r < op.length; r++) {
                for (int k = 0; k < 3; k++) {
                    champ(cols[k], 100 + r * 18, largeurs[k], op[r][2 * k], op[r][2 * k + 1]);
                }
            }

            // Compagnie et contrat.
            encadre(150, 56, XI, 190);
            if (!logo(d.compagnie().logo(), XI + 20, 156, 150, 44, true)) {
                for (var l : decouper(d.compagnie().nom(), GRAS, 13, 160).subList(0, 1)) {
                    texteCentre(GRAS, 13, XI + 95, 183, ENCRE, l);
                }
            }
            var xk = XI + 198;
            encadre(150, 56, xk, xd - xk);
            centreSouligneDans(xk, xd, 166, "CONTRAT D'ASSURANCE");
            var xk2 = xk + 208;
            champ(xk + 12, 184, 194, "N° Police", c.numero());
            champ(xk2, 184, xd - xk2 - 6, "Branche", "Automobile");
            champ(xk + 12, 200, 194, "Catégorie", "CAT" + v.path("categorie").asString() + " - " + AttestationPdf.genre(v));
            champ(xk2, 200, xd - xk2 - 6, "Avenant", "-");

            // Client et objet assuré.
            var lc = 216f;
            encadre(214, 92, XI, lc);
            var nom = (c.assure().prenom() + " " + c.assure().nom()).strip();
            champ(XI + 12, 232, lc - 20, "Client", nom.isEmpty() ? "-" : nom);
            champ(XI + 12, 249, lc - 20, "Adresse", "-");
            champ(XI + 12, 266, lc - 20, "Ville / Pays", "Sénégal");
            champ(XI + 12, 283, lc - 20, "Mob", vide(c.assure().telephone()));
            champ(XI + 12, 300, lc - 20, "Email", "-");
            var xo = XI + lc + 8;
            encadre(214, 92, xo, xd - xo);
            centreSouligneDans(xo, xd, 230, "OBJET ASSURÉ");
            var xo2 = xo + 150;
            var vehicule = vide(d.marque()) + (d.modele() == null || d.modele().isBlank() ? "" : " - " + d.modele().toUpperCase(Locale.FRENCH));
            var valeur = v.path("valeurDeclaree").isMissingNode() || v.path("valeurDeclaree").isNull() ? "-"
                    : montant(v.path("valeurDeclaree").asLong());
            String[][] objet = {
                {"Véhicule", vehicule, AttestationPdf.estChassis(AttestationPdf.txt(v, "immatriculation")) ? "N° châssis" : "Immatricule", AttestationPdf.txt(v, "immatriculation")},
                {"Nbre places", AttestationPdf.txt(v, "nombrePlaces"), "Puissance", AttestationPdf.estMoto(v) ? AttestationPdf.txt(v, "cylindreeCm3") + " cm³" : AttestationPdf.txt(v, "puissanceFiscaleCv") + " CV"},
                {"Énergie", AttestationPdf.energie(AttestationPdf.txt(v, "energie")), "Année", AttestationPdf.txt(v, "annee")},
                {"Fin visite tech.", d.finVisiteTechnique() == null ? "-" : AttestationPdf.DATE.format(d.finVisiteTechnique()),
                    "Valeur déclarée", valeur},
            };
            for (int r = 0; r < objet.length; r++) {
                champ(xo + 12, 249 + r * 17, 136, objet[r][0], objet[r][1]);
                champ(xo2, 249 + r * 17, xd - xo2 - 8, objet[r][2], objet[r][3]);
            }

            // Risques couverts.
            var hr = 314f;
            encadre(hr, hRisques);
            rectangle(XI + 8, hr + 8, xd - XI - 16, 20, BANDEAU);
            cadre(XI + 8, hr + 8, xd - XI - 16, 20, GRIS, 0.6f);
            centreSouligneDans(XI, xd, hr + 22, "RISQUES COUVERTS");
            var colR = new float[] {XI + 12, 210, 318, 412, 488};
            String[] titres = {"Garanties", "Conditions générales", "Capitaux garantis", "Franchises", "Prime"};
            for (int k = 0; k < titres.length; k++) {
                texte(GRAS, TAILLE, colR[k], hr + 44, ENCRE, titres[k]);
                trait(colR[k], hr + 45.5f, colR[k] + largeurTexte(GRAS, TAILLE, titres[k]), hr + 45.5f, ENCRE, 0.6f);
            }
            var y = hr + 62;
            for (var l : lignes) {
                texteAjuste(NORMAL, TAILLE, colR[0], y, colR[1] - colR[0] - 8, ENCRE, l.path("garantie").path("libelle").asString());
                texte(NORMAL, TAILLE, colR[1], y, ENCRE, "-");
                texte(NORMAL, TAILLE, colR[2], y, ENCRE, "-");
                texte(NORMAL, TAILLE, colR[3], y, ENCRE, "-");
                texteDroite(NORMAL, TAILLE, xd - 12, y, ENCRE, montant(l.path("montant").asLong()));
                y += pasLigne;
            }

            // Conditions spéciales.
            var hs = hr + hRisques + 8;
            encadre(hs, 34);
            champ(XI + 12, hs + 21, xd - XI - 24, "Conditions spéciales", "Néant.");

            // Période et prime.
            var hp = hs + 42;
            var lp = 300f;
            encadre(hp, 50, XI, lp);
            centreSouligneDans(XI, XI + lp, hp + 19, "Période de validité");
            champ(XI + 14, hp + 38, 136, "Du", AttestationPdf.DATE.format(c.dateDebut()) + " à 00h00");
            champ(XI + 152, hp + 38, 140, "Au", AttestationPdf.DATE.format(c.dateFin()) + " à 23h59");
            encadre(hp, 50, XI + lp + 8, xd - XI - lp - 8);
            centreSouligneDans(XI + lp + 8, xd, hp + 19, "Total payé (TTC)");
            texteCentre(NORMAL, 11, (XI + lp + 8 + xd) / 2, hp + 38, ENCRE, montant(c.totalPaye()));

            // Conditions et dispositions légales.
            var hl = hp + 58;
            encadre(hl, 100);
            centreSouligneDans(XI, xd, hl + 16, "CONDITIONS ET DISPOSITIONS LÉGALES");
            var legal = "Cette note récapitule le contrat d'assurance automobile souscrit via Walloo24 auprès de "
                    + d.compagnie().nom() + ", régi par le Code des assurances des États membres de la CIMA et par les conditions "
                    + "générales de la compagnie, qui font partie intégrante du contrat. La prise d'effet du contrat est subordonnée "
                    + "au paiement de la prime (article 13 du Code CIMA) : conservez la preuve de votre paiement. Cette note ne vaut "
                    + "que présomption de garantie à la charge de l'assureur. En cas de sinistre, déclarez-le dans l'application "
                    + "Walloo24 ou auprès de la compagnie en indiquant le numéro de police.";
            var hlt = hl + 32;
            for (var l : decouper(legal, NORMAL, 8, xd - XI - 28)) {
                texte(NORMAL, 8, XI + 14, hlt, ENCRE, l);
                hlt += 11;
            }

            // Message.
            var hm = hl + 108;
            encadre(hm, 44);
            rectangle(XI + 8, hm + 6, xd - XI - 16, 32, FOND_MESSAGE);
            texteCentre(GRAS, 9, largeur / 2, hm + 18, ROUGE, "MESSAGE");
            trait(largeur / 2 - largeurTexte(GRAS, 9, "MESSAGE") / 2, hm + 19.5f, largeur / 2 + largeurTexte(GRAS, 9, "MESSAGE") / 2,
                    hm + 19.5f, ROUGE, 0.6f);
            texteCentre(GRAS, 8.5f, largeur / 2, hm + 31, ROUGE, demonstration
                    ? "DOCUMENT DE DÉMONSTRATION : sans valeur d'assurance (tarifs et paiement fictifs)."
                    : "Retrouvez votre attestation et le suivi de vos sinistres dans l'application Walloo24.");

            // Pied de page.
            var tel = d.compagnie().telephone();
            texteCentre(GRAS, 10, largeur / 2, finMessage + 30, ENCRE, tel == null || tel.isBlank()
                    ? "Pour toute information ou assistance, contactez le service client depuis l'application Walloo24."
                    : "Pour toute information ou assistance, contactez " + d.compagnie().nom() + " au " + tel + ".");
            texteDroite(NORMAL, 7, xf, hauteur - 8, GRIS, "Émise le " + AttestationPdf.DATE.format(horloge.aujourdhui()) + " via Walloo24");
        }

        /** Encadré blanc bordé, sur toute la largeur. */
        private void encadre(float haut, float h) throws IOException {
            encadre(haut, h, XI, largeur - 2 * XI);
        }

        private void encadre(float haut, float h, float x, float l) throws IOException {
            rectangle(x, haut, l, h, Color.WHITE);
            cadre(x, haut, l, h, BORD, 1);
        }

        /** « Libellé : valeur », valeur réduite au besoin pour tenir dans {@code max}. */
        private void champ(float x, float haut, float max, String libelle, String valeur) throws IOException {
            var l = libelle + " :";
            texte(GRAS, TAILLE, x, haut, ENCRE, l);
            trait(x, haut + 1.5f, x + largeurTexte(GRAS, TAILLE, libelle), haut + 1.5f, ENCRE, 0.6f);
            var decalage = largeurTexte(GRAS, TAILLE, l) + 3;
            texteAjuste(NORMAL, TAILLE, x + decalage, haut, max - decalage, ENCRE, valeur);
        }

        /** « LIBELLÉ : valeur » centré, libellé souligné. */
        private void centreSouligne(float haut, String libelle, String valeur) throws IOException {
            var total = largeurTexte(GRAS, 10, libelle + ": ") + largeurTexte(NORMAL, 10, valeur);
            var x = largeur / 2 - total / 2;
            texte(GRAS, 10, x, haut, ENCRE, libelle + ":");
            trait(x, haut + 1.5f, x + largeurTexte(GRAS, 10, libelle), haut + 1.5f, ENCRE, 0.6f);
            texte(NORMAL, 10, x + largeurTexte(GRAS, 10, libelle + ": "), haut, ENCRE, valeur);
        }

        private void centreSouligneDans(float x1, float x2, float haut, String titre) throws IOException {
            var l = largeurTexte(GRAS, 10, titre);
            var x = (x1 + x2) / 2 - l / 2;
            texte(GRAS, 10, x, haut, ENCRE, titre);
            trait(x, haut + 1.5f, x + l, haut + 1.5f, ENCRE, 0.6f);
        }
    }

    private static String moyen(String code) {
        return switch (code) {
            case "WAVE" -> "Wave";
            case "ORANGE_MONEY" -> "Orange Money";
            case "FREE_MONEY" -> "Free Money";
            case "CARTE" -> "Carte bancaire";
            default -> code;
        };
    }
}
