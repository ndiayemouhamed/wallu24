package sn.walloo.simulation.internal;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.simulation.internal.LecteurCarteGrise.Image;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeType;

/**
 * Lecture automatique de la carte grise (décision du 05/12/2026) : contrôle des deux photos, appel du
 * lecteur, puis remise en forme des champs pour la simulation (énergie, puissance, places, cylindrée).
 * Le client vérifie toujours ce qui a été lu avant de voir les prix.
 */
@Service
class ServiceLectureCarteGrise {

    /** Même limite que les pièces justificatives (P31). */
    static final long TAILLE_MAX = 5L * 1024 * 1024;
    private static final DateTimeFormatter DATE_IMPRIMEE = DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final int TEXTE_MAX = 50;
    private static final Logger LOG = LoggerFactory.getLogger(ServiceLectureCarteGrise.class);
    /** Noms des champs de l'outil → noms de l'API, pour {@code aVerifier}. */
    private static final Map<String, String> NOMS = Map.ofEntries(
            Map.entry("immatriculation", "immatriculation"), Map.entry("titulaire", "titulaire"),
            Map.entry("date_premiere_mise_en_circulation", "datePremiereMiseEnCirculation"),
            Map.entry("genre", "genre"), Map.entry("carrosserie", "carrosserie"), Map.entry("marque", "marque"),
            Map.entry("modele", "modele"), Map.entry("energie", "energie"), Map.entry("puissance_cv", "puissanceCv"),
            Map.entry("cylindree_cm3", "cylindreeCm3"), Map.entry("places", "places"), Map.entry("categorie", "categorie"));

    private final LecteurCarteGrise lecteur;

    ServiceLectureCarteGrise(LecteurCarteGrise lecteur) {
        this.lecteur = lecteur;
    }

    CarteGriseLue lire(MultipartFile recto, MultipartFile verso) {
        if (!lecteur.configure()) {
            throw new ErreurMetier(CodeErreur.LECTURE_INDISPONIBLE,
                    "La lecture automatique n'est pas disponible pour le moment : remplissez à la main.");
        }
        return interpreter(lecteur.lire(image(recto, "recto"), image(verso, "verso")));
    }

    /** Photo acceptée : JPEG, PNG ou WebP reconnu à ses premiers octets (le type annoncé ne suffit pas), 5 Mo au plus. */
    static Image image(MultipartFile fichier, String face) {
        if (fichier.getSize() > TAILLE_MAX) {
            throw ErreurMetier.surChamp(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Photo trop lourde (5 Mo au plus).", face, "5 Mo au plus");
        }
        byte[] octets;
        try {
            octets = fichier.getBytes();
        } catch (IOException ex) {
            throw ErreurMetier.surChamp(CodeErreur.REQUETE_INVALIDE, "Photo illisible.", face, "illisible");
        }
        var type = typeImage(octets);
        if (type == null) {
            throw ErreurMetier.surChamp(CodeErreur.TYPE_MEDIA_NON_SUPPORTE, "Envoyez une photo (JPEG, PNG ou WebP).", face, "pas une photo");
        }
        return new Image(octets, type);
    }

    static String typeImage(byte[] o) {
        if (o.length > 3 && (o[0] & 0xFF) == 0xFF && (o[1] & 0xFF) == 0xD8 && (o[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (o.length > 8 && (o[0] & 0xFF) == 0x89 && o[1] == 'P' && o[2] == 'N' && o[3] == 'G') return "image/png";
        if (o.length > 12 && o[0] == 'R' && o[1] == 'I' && o[2] == 'F' && o[3] == 'F'
                && o[8] == 'W' && o[9] == 'E' && o[10] == 'B' && o[11] == 'P') return "image/webp";
        return null;
    }

    /**
     * Champs de l'outil → réponse de l'API ; {@code 422 CARTE_GRISE_ILLISIBLE} si le modèle juge les photos
     * illisibles ou si rien d'utile n'a été lu. Tolère les écarts des modèles sans sortie structurée
     * (Ollama Cloud) : « lisible » en texte ou absent, objet emballé dans une clé, noms des champs de l'API.
     * La cause d'un refus est journalisée, sans le contenu de la carte.
     */
    static CarteGriseLue interpreter(JsonNode brut) {
        var c = deballer(brut);
        if (c == null || c.getNodeType() != JsonNodeType.OBJECT) {
            LOG.warn("Lecture de carte grise : réponse du modèle qui n'est pas un objet JSON");
            throw illisible();
        }
        var lisible = c.path("lisible");
        if ((lisible.getNodeType() == JsonNodeType.BOOLEAN && !lisible.asBoolean())
                || (lisible.getNodeType() == JsonNodeType.STRING && "false".equalsIgnoreCase(lisible.asString().strip()))) {
            LOG.info("Lecture de carte grise : photos jugées illisibles par le modèle");
            throw illisible();
        }
        var genre = texte(champ(c, "genre"));
        var lue = new CarteGriseLue(
                immatriculation(texte(champ(c, "immatriculation"))),
                titulaire(texte(champ(c, "titulaire"))),
                date(texte(champ(c, "date_premiere_mise_en_circulation"))),
                genre,
                texte(champ(c, "carrosserie")),
                texte(champ(c, "categorie")),
                texte(champ(c, "marque")),
                texte(champ(c, "modele")),
                energie(texte(champ(c, "energie"))),
                entier(champ(c, "puissance_cv"), 1, 99),
                entier(champ(c, "cylindree_cm3"), 1, 10_000),
                entier(champ(c, "places"), 1, 100),
                engin(genre),
                aVerifier(champ(c, "a_verifier")));
        if (lue.immatriculation() == null && lue.puissanceCv() == null && lue.cylindreeCm3() == null && lue.marque() == null) {
            var cles = new java.util.TreeSet<String>();
            for (var e : c.properties()) cles.add(e.getKey());
            LOG.warn("Lecture de carte grise : aucun champ utile lu (clés reçues : {})", cles);
            throw illisible();
        }
        return lue;
    }

    /** {"carte_grise": {…}} → {…} : un objet seul dans une clé, sans « lisible » au premier niveau. */
    private static JsonNode deballer(JsonNode n) {
        if (n != null && n.getNodeType() == JsonNodeType.OBJECT && n.size() == 1 && n.path("lisible").isMissingNode()) {
            for (var e : n.properties()) {
                if (e.getValue().getNodeType() == JsonNodeType.OBJECT) return e.getValue();
            }
        }
        return n;
    }

    /** Champ sous son nom d'outil (puissance_cv) ou, à défaut, sous son nom d'API (puissanceCv). */
    private static JsonNode champ(JsonNode c, String nom) {
        var v = c.path(nom);
        if (!v.isMissingNode() && !v.isNull()) return v;
        return nom.equals("a_verifier") ? c.path("aVerifier") : c.path(NOMS.getOrDefault(nom, nom));
    }

    /** « ab-416-hv » → « AB 416 HV » : le format des plaques de l'API (espaces). */
    static String immatriculation(String lu) {
        if (lu == null) return null;
        var p = lu.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9 -]", "").strip().replaceAll("[ -]+", " ");
        return p.replaceAll("[^A-Z0-9]", "").length() < 4 ? null : p;
    }

    /** « MME/MLE SOW MAIMOUNA » → « SOW MAIMOUNA » (la civilité n'est pas un nom). */
    static String titulaire(String lu) {
        if (lu == null) return null;
        var t = lu.replaceFirst("(?i)^(MME/MLE|MME|MLLE|MLE|MR|M\\.|M)\\s+", "").strip();
        return t.isEmpty() ? null : t;
    }

    static LocalDate date(String lu) {
        if (lu == null) return null;
        try {
            return LocalDate.parse(lu.strip(), DATE_IMPRIMEE);
        } catch (DateTimeParseException ex) {
            try {
                return LocalDate.parse(lu.strip());
            } catch (DateTimeParseException ex2) {
                return null;
            }
        }
    }

    /** Carburant de l'application : ESSENCE, DIESEL, ELECTRIQUE ou HYBRIDE ; null si inconnu. */
    static String energie(String lu) {
        if (lu == null) return null;
        var e = sansAccents(lu).replaceAll("[^A-Z]", ""); // « Gas-oil » → GASOIL
        if (e.contains("HYBRID")) return "HYBRIDE";
        if (e.contains("ELECTR")) return "ELECTRIQUE";
        if (e.contains("GAZOLE") || e.contains("GASOIL") || e.contains("GASOL") || e.contains("DIESEL")) return "DIESEL";
        if (e.contains("ESSENCE") || e.contains("SUPER")) return "ESSENCE";
        return null;
    }

    /** Catégorie 5 : moto ou triporteur, d'après le genre ; null pour une voiture ou un genre inconnu. */
    static String engin(String genre) {
        if (genre == null) return null;
        var g = sansAccents(genre);
        if (g.contains("TRICYCLE") || g.contains("TRIPORTEUR")) return "TRIPORTEUR";
        if (g.contains("MOTO") || g.contains("CYCLOMOTEUR") || g.contains("SCOOTER")) return "MOTO";
        return null;
    }

    private static String sansAccents(String s) {
        return java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toUpperCase(Locale.ROOT);
    }

    private static String texte(JsonNode n) {
        if (n == null || n.getNodeType() != JsonNodeType.STRING) return null;
        var t = n.asString().strip();
        if (t.isEmpty()) return null;
        return t.length() > TEXTE_MAX ? t.substring(0, TEXTE_MAX).strip() : t;
    }

    /** Entier lu (nombre, ou texte comme « 14 CV ») dans les bornes ; null sinon. */
    static Integer entier(JsonNode n, int min, int max) {
        if (n == null) return null;
        Integer v = null;
        if (n.getNodeType() == JsonNodeType.NUMBER) {
            v = n.asInt();
        } else if (n.getNodeType() == JsonNodeType.STRING) {
            var chiffres = n.asString().replaceAll("[^0-9]", "");
            if (!chiffres.isEmpty() && chiffres.length() <= 6) v = Integer.parseInt(chiffres);
        }
        return v != null && v >= min && v <= max ? v : null;
    }

    private static List<String> aVerifier(JsonNode n) {
        var liste = new ArrayList<String>();
        if (n == null || n.getNodeType() != JsonNodeType.ARRAY) return liste;
        for (int i = 0; i < n.size(); i++) {
            var nom = NOMS.get(String.valueOf(texte(n.get(i))));
            if (nom != null && !liste.contains(nom)) liste.add(nom);
        }
        return liste;
    }

    private static ErreurMetier illisible() {
        return new ErreurMetier(CodeErreur.CARTE_GRISE_ILLISIBLE,
                "Carte grise difficile à lire : reprenez les photos bien à plat et à la lumière, ou remplissez à la main.");
    }
}
