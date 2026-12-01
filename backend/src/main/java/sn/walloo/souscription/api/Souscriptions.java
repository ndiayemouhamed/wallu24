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
}
