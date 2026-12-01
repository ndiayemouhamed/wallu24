package sn.walloo.iam.api;

import java.util.Optional;
import java.util.UUID;

/** Nom affichable d'un compte (auteur d'une version de tarif, d'une action du back office). */
public interface Comptes {

    /** Login du compte, ou son téléphone pour un client ; vide si le compte n'existe pas. */
    Optional<String> nom(UUID compteId);
}
