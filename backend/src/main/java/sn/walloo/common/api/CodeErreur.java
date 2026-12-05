package sn.walloo.common.api;

import java.util.Locale;

/**
 * Codes d'erreur stables de l'API (api/codes-erreur.md).
 *
 * <p>Chaque code a un statut HTTP et un titre fixes. Toute modification doit être
 * reportée dans {@code api/openapi.yaml} et {@code api/codes-erreur.md} ;
 * {@code CodeErreurContratTest} échoue sinon.
 */
public enum CodeErreur {

    REQUETE_INVALIDE(400, "Requête invalide"),
    VALIDATION_ECHOUEE(400, "Données invalides"),
    NON_AUTHENTIFIE(401, "Authentification requise"),
    IDENTIFIANTS_INVALIDES(401, "Identifiants invalides"),
    REFRESH_TOKEN_INVALIDE(401, "Session expirée"),
    ACCES_REFUSE(403, "Accès refusé"),
    RESSOURCE_INTROUVABLE(404, "Ressource introuvable"),
    METHODE_NON_SUPPORTEE(405, "Méthode non supportée"),
    VALEUR_DEJA_UTILISEE(409, "Valeur déjà utilisée"),
    CONFLIT_VERSION(409, "Modification concurrente"),
    FICHIER_TROP_VOLUMINEUX(413, "Fichier trop volumineux"),
    TYPE_MEDIA_NON_SUPPORTE(415, "Type de contenu non supporté"),
    CATEGORIE_NON_SUPPORTEE(422, "Catégorie non prise en charge"),
    DATE_DEBUT_INVALIDE(422, "Date de début invalide"),
    GARANTIE_INCONNUE(422, "Garantie inconnue"),
    GARANTIE_RC_OBLIGATOIRE(422, "Responsabilité civile obligatoire"),
    COMPAGNIE_INCONNUE(422, "Compagnie inconnue"),
    CODE_SMS_INVALIDE(422, "Code incorrect"),
    CODE_SECRET_INCORRECT(422, "Code secret incorrect"),
    INSCRIPTION_EXPIREE(422, "Inscription expirée"),
    INSCRIPTION_NON_VERIFIEE(422, "Numéro non vérifié"),
    OFFRE_INCOMPLETE(422, "Offre incomplète"),
    DEVIS_EXPIRE(422, "Devis expiré"),
    PIECE_MANQUANTE(422, "Pièce manquante"),
    MOYEN_PAIEMENT_NON_AUTORISE(422, "Moyen de paiement non autorisé"),
    CODE_VENDEUR_INVALIDE(422, "Code vendeur invalide"),
    CODE_PROMO_INVALIDE(422, "Code promo invalide"),
    VEHICULE_DEJA_ASSURE(409, "Véhicule déjà assuré"),
    PAIEMENT_DEJA_CONFIRME(409, "Paiement déjà confirmé"),
    SIGNATURE_INVALIDE(401, "Signature invalide"),
    PRODUIT_INCOMPLET(422, "Produit incomplet"),
    CONTROLE_TARIF_REQUIS(422, "Contrôle des tarifs requis"),
    CONTRAT_NON_ANNULABLE(409, "Contrat non annulable"),
    CARTE_GRISE_ILLISIBLE(422, "Carte grise illisible"),
    TROP_DE_REQUETES(429, "Trop de requêtes"),
    LECTURE_INDISPONIBLE(503, "Lecture indisponible"),
    ERREUR_INTERNE(500, "Erreur interne");

    private static final String PREFIXE_TYPE = "urn:walloo24:erreur:";

    private final int statutHttp;
    private final String titre;

    CodeErreur(int statutHttp, String titre) {
        this.statutHttp = statutHttp;
        this.titre = titre;
    }

    public int statutHttp() {
        return statutHttp;
    }

    public String titre() {
        return titre;
    }

    /** URI du champ {@code type} des Problem Details, ex. {@code urn:walloo24:erreur:categorie-non-supportee}. */
    public String typeUri() {
        return PREFIXE_TYPE + name().toLowerCase(Locale.ROOT).replace('_', '-');
    }

    /**
     * Code générique pour un statut HTTP produit par le framework (ex. 405, 415),
     * quand aucune exception métier n'en fixe un.
     */
    public static CodeErreur pourStatut(int statutHttp) {
        return switch (statutHttp) {
            case 400 -> REQUETE_INVALIDE;
            case 401 -> NON_AUTHENTIFIE;
            case 403 -> ACCES_REFUSE;
            case 404 -> RESSOURCE_INTROUVABLE;
            case 405 -> METHODE_NON_SUPPORTEE;
            case 413 -> FICHIER_TROP_VOLUMINEUX;
            case 415 -> TYPE_MEDIA_NON_SUPPORTE;
            case 429 -> TROP_DE_REQUETES;
            default -> statutHttp >= 500 ? ERREUR_INTERNE : REQUETE_INVALIDE;
        };
    }
}
