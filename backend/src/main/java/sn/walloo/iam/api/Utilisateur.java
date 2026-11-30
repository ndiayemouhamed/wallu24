package sn.walloo.iam.api;

import java.util.Set;
import java.util.UUID;

/**
 * Compte à l'origine de la requête, avec ses droits effectifs (lus en base à chaque requête :
 * un changement de profil s'applique sans attendre l'expiration du jeton).
 *
 * @param operateurId opérateur du compte ; {@code null} pour un compte plateforme
 */
public record Utilisateur(UUID compteId, UUID operateurId, Set<String> profils, Set<String> permissions) {

    /** Profil qui voit et administre tous les opérateurs (R4). */
    public static final String PROFIL_PLATEFORME = "ADMIN_PLATEFORME";

    public Utilisateur {
        profils = Set.copyOf(profils);
        permissions = Set.copyOf(permissions);
    }

    /** Vrai pour {@code ADMIN_PLATEFORME} : pas de cloisonnement par opérateur (R4). */
    public boolean porteeGlobale() {
        return profils.contains(PROFIL_PLATEFORME);
    }

    public boolean aPermission(String code) {
        return permissions.contains(code);
    }

    /** L'opérateur donné est-il visible par ce compte (R4) ? */
    public boolean voitOperateur(UUID operateur) {
        return porteeGlobale() || (operateurId != null && operateurId.equals(operateur));
    }
}
