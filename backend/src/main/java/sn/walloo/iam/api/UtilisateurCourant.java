package sn.walloo.iam.api;

/** Accès au compte authentifié de la requête en cours, pour les autres modules. */
public interface UtilisateurCourant {

    /**
     * Le compte authentifié et ses droits. Lève une {@code ErreurMetier NON_AUTHENTIFIE}
     * si la requête n'est pas authentifiée ou si le compte n'existe plus ou est inactif.
     */
    Utilisateur exiger();
}
