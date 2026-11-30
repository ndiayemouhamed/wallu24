package sn.walloo.iam.internal;

import java.util.HashSet;
import java.util.UUID;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/** Compte du jeton de la requête ; profils et permissions relus en base. */
@Component
class UtilisateurCourantJwt implements UtilisateurCourant {

    private final CompteJdbc comptes;

    UtilisateurCourantJwt(CompteJdbc comptes) {
        this.comptes = comptes;
    }

    @Override
    public Utilisateur exiger() {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken jeton)) {
            throw nonAuthentifie();
        }
        UUID id;
        try {
            id = UUID.fromString(jeton.getToken().getSubject());
        } catch (IllegalArgumentException | NullPointerException e) {
            throw nonAuthentifie();
        }
        var compte = comptes.parId(id).filter(c -> c.statut() == CompteJdbc.Statut.ACTIF)
                .orElseThrow(UtilisateurCourantJwt::nonAuthentifie);
        return new Utilisateur(compte.id(), compte.operateurId(),
                new HashSet<>(comptes.profils(id)), new HashSet<>(comptes.permissions(id)));
    }

    private static ErreurMetier nonAuthentifie() {
        return new ErreurMetier(CodeErreur.NON_AUTHENTIFIE, "Un jeton d'accès valide est requis.");
    }
}
