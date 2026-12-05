package sn.walloo.souscription.internal;

import java.awt.Color;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.Horloge;
import sn.walloo.souscription.internal.DocumentsContrat.Donnees;
import tools.jackson.databind.JsonNode;

/**
 * Attestation d'assurance automobile en PDF (L2-T6), une page A4, sur le modèle des attestations
 * délivrées au Sénégal : bloc véhicule, bandeau de la compagnie, volet détachable à présenter lors
 * d'un contrôle.
 *
 * <p>Le numéro d'attestation, la clé de sécurité et le QR code sont délivrés par l'assureur : tant
 * qu'ils ne sont pas transmis, leurs emplacements restent vides. Tant que les données du catalogue
 * et les paiements sont fictifs, l'attestation porte la mention « démonstration, sans valeur »
 * ({@code walloo.attestation.demonstration}, vrai par défaut).
 */
@Component
class AttestationPdf {

    static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    static final DateTimeFormatter DATE_HEURE = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");

    private static final Color MARINE = new Color(0x23, 0x2E, 0x7A);
    private static final Color BLEU = new Color(0x2E, 0x66, 0xC9);
    private static final Color BLEU_VOLET = new Color(0x2F, 0x6D, 0xB5);
    private static final Color ENCRE = new Color(0x1E, 0x1E, 0x24);
    private static final Color GRIS = new Color(0x55, 0x5B, 0x66);
    private static final Color GRIS_CLAIR = new Color(0x9A, 0xA1, 0xAC);
    private static final Color FOND_GRIS = new Color(0xEE, 0xEE, 0xF1);
    private static final Color FOND_BAS = new Color(0xF3, 0xF6, 0xFA);
    private static final Color FILIGRANE = new Color(0xD8, 0xE0, 0xEB);
    private static final Color BORD_BLEU = new Color(0x9D, 0xB5, 0xE4);
    private static final Color ALERTE = new Color(0xB4, 0x23, 0x18);
    private static final Color FOND_ALERTE = new Color(0xFD, 0xEC, 0xEA);
    private static final float M = 24;

    private final boolean demonstration;
    private final Horloge horloge;

    AttestationPdf(@Value("${walloo.attestation.demonstration:true}") boolean demonstration, Horloge horloge) {
        this.demonstration = demonstration;
        this.horloge = horloge;
    }

    byte[] generer(Donnees d) {
        return new Rendu(d).page("Attestation d'assurance " + d.contrat().numero());
    }

    /** Un rendu par document : les champs de {@link DessinPdf} ne sont pas partagés entre requêtes. */
    private final class Rendu extends DessinPdf {

        private final Donnees d;

        Rendu(Donnees d) {
            this.d = d;
        }

        @Override
        protected void dessiner() throws IOException {
            var c = d.contrat();
            var v = c.vehicule();
            var droite = largeur - M;

            // En-tête : compagnie à gauche, Walloo24 à droite.
            if (!logo(d.compagnie().logo(), M, 24, 180, 44, false)) {
                texteAjuste(GRAS, 15, M, 52, 260, MARINE, d.compagnie().nom());
            }
            arrondi(droite - 132, 28, 132, 34, 17, ENCRE, null);
            texte(GRAS, 12, droite - 112, 44, Color.WHITE, "WALLOO24");
            texte(NORMAL, 7, droite - 112, 54, Color.WHITE, "Souscription en ligne");

            // Titre et bloc véhicule.
            rectangle(M, 82, 2.2f, 92, MARINE);
            texte(GRAS, 27, M + 10, 108, MARINE, "ATTESTATION");
            texte(GRAS, 27, M + 10, 138, MARINE, "D'ASSURANCE");
            texte(GRAS, 27, M + 10, 168, MARINE, "AUTOMOBILE");
            var xb = 322f;
            arrondi(xb, 80, droite - xb, 114, 10, FOND_GRIS, null);
            texte(NORMAL, 9.5f, xb + 14, 98, ENCRE, estChassis(txt(v, "immatriculation")) ? "N° CHÂSSIS :" : "N° IMM :");
            texteAjuste(GRAS, 14, xb + 14, 114, droite - xb - 28, MARINE, txt(v, "immatriculation"));
            texte(NORMAL, 9.5f, xb + 14, 132, ENCRE, "GENRE");
            texteAjuste(GRAS, 14, xb + 14, 148, droite - xb - 28, MARINE, genre(v).toUpperCase(Locale.FRENCH));
            texte(NORMAL, 9.5f, xb + 14, 166, ENCRE, "MARQUE");
            texteAjuste(GRAS, 14, xb + 14, 182, droite - xb - 28, MARINE, vide(d.marque()).toUpperCase(Locale.FRENCH));

            // Bandeau de la compagnie.
            var yb = 206f;
            var hb = 76f;
            arrondi(M, yb, droite - M, hb, 6, Color.WHITE, BORD_BLEU);
            arrondi(M, yb, 196, hb, 6, 38, 38, 6, BLEU, null);
            if (d.compagnie().logo() != null) {
                arrondi(M + 12, yb + 12, 150, hb - 24, 6, Color.WHITE, null);
                if (!logo(d.compagnie().logo(), M + 20, yb + 16, 134, hb - 32, true)) {
                    texteAjuste(GRAS, 13, M + 20, yb + 42, 134, BLEU, d.compagnie().nom());
                }
            } else {
                var lignes = decouper(d.compagnie().nom(), GRAS, 15, 160);
                var h0 = yb + hb / 2 + 5 - (lignes.size() - 1) * 9;
                for (var l : lignes.subList(0, Math.min(2, lignes.size()))) {
                    texte(GRAS, 15, M + 16, h0, Color.WHITE, l);
                    h0 += 18;
                }
            }
            var xc = M + 214;
            var lignesContact = new java.util.ArrayList<String>();
            if (d.compagnie().adresse() != null && !d.compagnie().adresse().isBlank()) {
                lignesContact.addAll(decouper(d.compagnie().adresse(), NORMAL, 10.5f, droite - xc - 12));
            }
            if (d.compagnie().telephone() != null && !d.compagnie().telephone().isBlank()) {
                lignesContact.add(d.compagnie().telephone());
            }
            if (d.compagnie().email() != null && !d.compagnie().email().isBlank()) {
                lignesContact.add(d.compagnie().email());
            }
            if (lignesContact.isEmpty()) {
                lignesContact.add(d.compagnie().nom());
            }
            var nb = Math.min(4, lignesContact.size());
            var hc = yb + hb / 2 + 4 - (nb - 1) * 7f;
            for (var l : lignesContact.subList(0, nb)) {
                texte(NORMAL, 10.5f, xc, hc, BLEU, l);
                hc += 14;
            }

            // Fond du bas, filigrane, mention de démonstration.
            var y0 = yb + hb + 14;
            rectangle(0, y0, largeur, hauteur - y0, FOND_BAS);
            for (int i = 0; i < 14; i++) {
                var dy = i * 26f;
                vague(y0 + 40 + dy, y0 - 30 + dy, y0 + 120 + dy, y0 + 20 + dy, 0, largeur, FILIGRANE);
            }
            if (demonstration) {
                rectangle(M, y0 + 6, droite - M, 22, FOND_ALERTE);
                texteCentre(GRAS, 9, largeur / 2, y0 + 20.5f, ALERTE,
                        "DOCUMENT DE DÉMONSTRATION : sans valeur d'assurance (tarifs et paiement fictifs).");
                y0 += 32;
            }

            // Colonne de gauche.
            var x = M + 18;
            var h = y0 + 22;
            texte(GRAS, 13, x, h, BLEU, "SOUSCRIPTEUR");
            var nom = (c.assure().prenom() + " " + c.assure().nom()).strip();
            texteAjuste(GRAS, 13, x, h + 18, 300, ENCRE, nom.isEmpty() ? c.assure().telephone() : nom.toUpperCase(Locale.FRENCH));
            h += 46;
            texte(GRAS, 13, x, h, BLEU, "VÉHICULE");
            h = champ(x, h + 17, "Modèle :", vide(d.modele()).toUpperCase(Locale.FRENCH));
            h = champ(x, h, "Police N° :", c.numero());
            texte(NORMAL, 10, x, h, ENCRE, "Valable du :");
            texte(NORMAL, 10, x + 120, h, ENCRE, "au :");
            texte(GRAS, 12.5f, x, h + 15, ENCRE, DATE.format(c.dateDebut()));
            texte(GRAS, 12.5f, x + 120, h + 15, ENCRE, DATE.format(c.dateFin()) + "  à  23:59");
            h += 30;
            arrondi(x - 6, h, 272, 46, 8, Color.WHITE, null);
            texte(NORMAL, 11.5f, x + 4, h + 17, BLEU, "N° attestation :");
            if (d.numeroAttestation() != null) {
                texte(GRAS, 15, x + 4, h + 37, BLEU, d.numeroAttestation());
            } else {
                texte(NORMAL, 9.5f, x + 4, h + 36, GRIS_CLAIR, "Délivré par l'assureur");
            }
            h += 64;
            h = champ(x, h, "Clé de sécurité :", d.cleSecurite() == null ? "-" : d.cleSecurite());
            h = champ(x, h, "Catégorie(s) :", genre(v));
            h = champ(x, h, "Nombre de places :", txt(v, "nombrePlaces"));
            if (estMoto(v)) {
                champ(x, h, "Cylindrée :", txt(v, "cylindreeCm3") + " cm³");
            } else {
                champ(x, h, "Puissance fiscale :", txt(v, "puissanceFiscaleCv") + " CV");
            }

            // Volet de droite (à présenter lors d'un contrôle).
            var xv = 372f;
            var lv = droite - xv;
            var hv = y0 + 4;
            arrondi(xv, hv, lv, 380, 10, BLEU_VOLET, null);
            texte(GRAS, 11.5f, xv + 14, hv + 26, Color.WHITE, "DATE SOUSCRIPTION");
            texte(NORMAL, 11.5f, xv + 14, hv + 44, Color.WHITE, DATE_HEURE.format(d.souscritLe().atZone(horloge.fuseau())));
            var xk = xv + 12;
            var lk = lv - 24;
            var hk = hv + 58;
            rectangle(xk, hk, lk, 308, Color.WHITE);
            var milieu = xk + lk / 2;
            if (!logo(d.compagnie().logo(), xk + 20, hk + 6, lk - 40, 18, true)) {
                texteAjuste(GRAS, 8.5f, xk + 8, hk + 19, lk - 16, BLEU, d.compagnie().nom());
            }
            texteCentre(GRAS, 9.5f, milieu, hk + 40, ENCRE, c.numero());
            pointilles(xk, hk + 46, xk + lk, ENCRE);
            rectangle(xk, hk + 48, lk, 12, BLEU_VOLET);
            rectangle(xk + 14, hk + 48, lk - 28, 20, Color.WHITE);
            if (d.numeroAttestation() != null) {
                texteCentre(GRAS, 9, milieu, hk + 62, ENCRE, d.numeroAttestation());
            } else {
                texteCentre(NORMAL, 7.5f, milieu, hk + 62, GRIS_CLAIR, "N° d'attestation de l'assureur");
            }
            texteCentre(GRAS, 14, milieu, hk + 90, BLEU, "ATTESTATION");
            texteCentre(GRAS, 14, milieu, hk + 107, BLEU, "D'ASSURANCE");
            var cote = 112f;
            cadrePointille(milieu - cote / 2, hk + 120, cote, cote, GRIS_CLAIR);
            texteCentre(NORMAL, 8, milieu, hk + 172, GRIS_CLAIR, "QR code");
            texteCentre(NORMAL, 8, milieu, hk + 183, GRIS_CLAIR, "délivré par l'assureur");
            pointilles(xk, hk + 248, xk + lk, ENCRE);
            texte(GRAS, 8.5f, xk + 8, hk + 266, BLEU, estChassis(txt(v, "immatriculation")) ? "Châssis :" : "N° d'imm :");
            texteAjuste(GRAS, 8.5f, xk + 58, hk + 266, lk - 64, ENCRE, txt(v, "immatriculation"));
            texte(GRAS, 8.5f, xk + 8, hk + 282, BLEU, "Expire le :");
            texte(GRAS, 8.5f, xk + 58, hk + 282, ENCRE, DATE.format(c.dateFin()) + " à 23:59");
            texteCentre(NORMAL, 7, milieu, hk + 300, GRIS, "À présenter lors d'un contrôle");

            // Garanties et pied de page.
            var hg = hv + 400;
            texte(GRAS, 9.5f, M + 18, hg, BLEU, "GARANTIES SOUSCRITES");
            var garanties = new java.util.ArrayList<String>();
            for (var l : c.lignes()) {
                if ("ACCORDEE".equals(l.path("statut").asString())) {
                    garanties.add(l.path("garantie").path("libelle").asString());
                }
            }
            var hl = hg + 14;
            for (var l : decouper(String.join(" · ", garanties), NORMAL, 9.5f, droite - M - 36)) {
                texte(NORMAL, 9.5f, M + 18, hl, ENCRE, l);
                hl += 12;
            }
            texte(GRAS, 9.5f, M + 18, hl + 4, ENCRE, "Prime payée (frais compris) : " + montant(c.totalPaye()));

            var hp = hauteur - 40;
            for (var l : decouper("Cette attestation vaut présomption d'assurance pendant la période indiquée, sous réserve du paiement "
                    + "de la prime. Elle ne remplace pas les conditions générales et particulières du contrat.", NORMAL, 7.5f, droite - M - 140)) {
                texte(NORMAL, 7.5f, M, hp, GRIS, l);
                hp += 10;
            }
            texteDroite(NORMAL, 7.5f, droite, hauteur - 40, GRIS, "Émise le " + DATE.format(horloge.aujourdhui()));
            texteDroite(NORMAL, 7.5f, droite, hauteur - 30, GRIS, "via Walloo24");
        }

        /** Libellé puis valeur en gras ; renvoie la position de la ligne suivante. */
        private float champ(float x, float h, String libelle, String valeur) throws IOException {
            texte(NORMAL, 10, x, h, ENCRE, libelle);
            texteAjuste(GRAS, 12.5f, x, h + 15, 310, ENCRE, valeur);
            return h + 35;
        }
    }

    /** Catégorie 5 avec cylindrée : la puissance s'exprime en cm³, pas en CV. */
    static boolean estMoto(JsonNode v) {
        return v.path("categorie").asInt() == 5 && v.path("cylindreeCm3").isIntegralNumber();
    }

    static String genre(JsonNode v) {
        return switch (v.path("categorie").asInt()) {
            case 1 -> "Véhicule particulier";
            case 2 -> "Transport privé de marchandises";
            case 3 -> "Transport public de marchandises";
            case 4 -> "Transport public de voyageurs";
            case 5 -> "Moto (2, 3, 4 roues)";
            default -> "Catégorie " + v.path("categorie").asString();
        };
    }

    /** Véhicule sans plaque, identifié par son numéro de châssis (VIN de 17 caractères). */
    static boolean estChassis(String identifiant) {
        return identifiant != null && identifiant.matches("[A-HJ-NPR-Z0-9]{17}");
    }

    static String txt(JsonNode n, String champ) {
        var v = n.path(champ);
        return v.isMissingNode() || v.isNull() ? "-" : v.asString();
    }

    static String energie(String code) {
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
