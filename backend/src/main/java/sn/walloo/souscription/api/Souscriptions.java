package sn.walloo.souscription.api;

import java.util.UUID;

/** Ce que le module paiement demande à la souscription. */
public interface Souscriptions {

    /** Montant à payer et contrat (en attente de paiement) rattaché au devis. */
    record AvantPaiement(UUID devisId, UUID contratId, long montant) {}

    /**
     * Contrôles avant paiement (contrat de {@code POST /souscriptions/devis/{id}/paiements}) : devis du client
     * (404), non payé (409 PAIEMENT_DEJA_CONFIRME), valide (422 DEVIS_EXPIRE), pièces exigées déposées
     * (422 PIECE_MANQUANTE), véhicule non couvert (409 VEHICULE_DEJA_ASSURE). Crée le contrat
     * EN_ATTENTE_PAIEMENT s'il n'existe pas encore.
     */
    AvantPaiement preparerPaiement(UUID devisId, UUID clientId);

    /** @param dejaActif le contrat était déjà actif : ce paiement est un doublon (P7) */
    record Activation(UUID contratId, String numero, boolean dejaActif) {}

    /**
     * Paiement confirmé : contrat ACTIF, devis PAYE, moyen et date du paiement retenus. Idempotent.
     *
     * @param moyen WAVE, ORANGE_MONEY, FREE_MONEY ou CARTE
     */
    Activation activer(UUID devisId, String moyen);

    /** Contrat vu du back office (BO-T7) : numéro, statut affiché (ACTIF, EXPIRE, ANNULE…) et total payé. */
    record ContratSuivi(UUID contratId, UUID devisId, String numero, String statut, long totalPaye) {}

    /**
     * Contrat visible par le compte du back office en cours (portée de {@code GET /contrats/{id}}) ;
     * sinon 404, ou 403 pour un compte client.
     */
    ContratSuivi contratVisible(UUID contratId);

    /** Annule un contrat actif ou en attente de paiement (BO-T8) ; 409 CONTRAT_NON_ANNULABLE sinon. */
    void annuler(UUID contratId, String motif, UUID auteur);

    /** Ventes d'une période (tableau de bord, BO-T12) : contrats payés, hors annulés, dans la portée du compte. */
    record Ventes(long nombre, long montant, long contratsActifs, java.util.List<VentesCompagnie> parCompagnie,
                  java.util.List<VentesJour> parJour) {}

    record VentesCompagnie(String compagnie, String nom, long nombre, long montant) {}

    record VentesJour(java.time.LocalDate jour, long nombre, long montant) {}

    /** @param operateurId portée ; {@code null} pour toute la plateforme */
    Ventes ventes(java.time.LocalDate du, java.time.LocalDate au, UUID operateurId);
}
