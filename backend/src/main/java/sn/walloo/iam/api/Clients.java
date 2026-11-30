package sn.walloo.iam.api;

import java.util.UUID;

/** Identité d'un compte client, pour les documents du contrat (attestation, L2-T6). */
public interface Clients {

    /** Prénom et nom vides pour un compte sans fiche client. */
    record Identite(String prenom, String nom, String telephone) {}

    Identite identite(UUID compteId);
}
