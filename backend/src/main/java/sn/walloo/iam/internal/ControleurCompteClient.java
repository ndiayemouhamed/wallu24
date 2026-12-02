package sn.walloo.iam.internal;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.iam.internal.MessagesCompte.AppareilConnecte;
import sn.walloo.iam.internal.MessagesCompte.ChangementCodeSecret;
import sn.walloo.iam.internal.MessagesCompte.ConfirmationCodeSecret;
import sn.walloo.iam.internal.MessagesCompte.Deconnexions;

/** {@code /me/code-secret}, {@code /me/appareils}, {@code /me/suppression} (api/openapi.yaml). */
@RestController
class ControleurCompteClient {

    private final ServiceCompteClient service;

    ControleurCompteClient(ServiceCompteClient service) {
        this.service = service;
    }

    @PutMapping("/me/code-secret")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changerCodeSecret(@AuthenticationPrincipal Jwt jeton, @Valid @RequestBody ChangementCodeSecret saisie) {
        service.changerCodeSecret(compte(jeton), session(jeton), saisie.pinActuel(), saisie.nouveauPin());
    }

    @PostMapping("/me/code-secret/verification")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void verifierCodeSecret(@AuthenticationPrincipal Jwt jeton, @Valid @RequestBody ConfirmationCodeSecret saisie) {
        service.verifierCodeSecret(compte(jeton), saisie.pin());
    }

    @GetMapping("/me/appareils")
    List<AppareilConnecte> appareils(@AuthenticationPrincipal Jwt jeton) {
        return service.appareils(compte(jeton), session(jeton));
    }

    @DeleteMapping("/me/appareils/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deconnecter(@AuthenticationPrincipal Jwt jeton, @PathVariable UUID id) {
        service.deconnecterAppareil(compte(jeton), id);
    }

    @PostMapping("/me/appareils/deconnexion-autres")
    Deconnexions deconnecterAutres(@AuthenticationPrincipal Jwt jeton) {
        return new Deconnexions(service.deconnecterAutres(compte(jeton), session(jeton)));
    }

    @PostMapping("/me/suppression")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void supprimer(@AuthenticationPrincipal Jwt jeton, @Valid @RequestBody ConfirmationCodeSecret saisie) {
        service.supprimer(compte(jeton), saisie.pin());
    }

    private static UUID compte(Jwt jeton) {
        return UUID.fromString(jeton.getSubject());
    }

    /** Connexion du jeton ; null pour un jeton émis avant l'ajout de la revendication. */
    private static UUID session(Jwt jeton) {
        var ses = jeton.getClaimAsString(ServiceAuthentification.CLAIM_SESSION);
        try {
            return ses == null ? null : UUID.fromString(ses);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
