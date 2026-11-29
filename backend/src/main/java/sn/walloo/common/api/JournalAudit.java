package sn.walloo.common.api;

import java.util.UUID;

/**
 * Journal d'audit en ajout seul. Aucune méthode de modification ni de suppression n'existe,
 * et la base l'interdit aussi (droits du rôle applicatif et triggers, migration V2).
 *
 * <p>L'écriture rejoint la transaction en cours : si l'opération métier est annulée,
 * son événement l'est aussi. Pour tracer un échec qui annule la transaction (ex. connexion
 * refusée), appeler le journal en dehors de cette transaction.
 */
public interface JournalAudit {

    /** Enregistre l'événement et renvoie son identifiant. */
    UUID enregistrer(EvenementAudit evenement);
}
