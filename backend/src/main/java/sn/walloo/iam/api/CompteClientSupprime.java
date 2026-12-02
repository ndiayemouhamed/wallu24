package sn.walloo.iam.api;

import java.time.Instant;
import java.util.UUID;

/**
 * Publié, dans la transaction de la suppression, quand un client supprime son compte.
 * La souscription archive alors ses contrats et efface ses véhicules enregistrés.
 */
public record CompteClientSupprime(UUID compteId, Instant le) {}
