package sn.walloo.organisation.api;

import java.util.Optional;
import java.util.UUID;

/** Réseaux vus par les autres modules (code vendeur, P22, P26). */
public interface Reseaux {

    record ReseauVendeur(UUID id, UUID operateurId, String code, String nom) {}

    /** Réseau actif d'un opérateur actif, par son code (insensible à la casse) ; vide sinon. */
    Optional<ReseauVendeur> actifParCode(String code);

    /** Nom de l'opérateur, même inactif (documents d'un contrat déjà émis) ; vide s'il n'existe pas. */
    Optional<String> nomOperateur(UUID id);
}
