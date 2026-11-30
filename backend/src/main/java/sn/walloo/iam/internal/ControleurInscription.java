package sn.walloo.iam.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.iam.internal.MessagesAuthentification.Jetons;
import sn.walloo.iam.internal.MessagesInscription.CodeSmsRequete;
import sn.walloo.iam.internal.MessagesInscription.FinalisationRequete;
import sn.walloo.iam.internal.MessagesInscription.Inscription;
import sn.walloo.iam.internal.MessagesInscription.InscriptionRequete;

/** {@code /inscriptions} (api/openapi.yaml, tag Inscription). Public : le client n'a pas encore de compte. */
@RestController
class ControleurInscription {

    private final ServiceInscription service;

    ControleurInscription(ServiceInscription service) {
        this.service = service;
    }

    @PostMapping("/inscriptions")
    ResponseEntity<Inscription> commencer(@Valid @RequestBody InscriptionRequete requete, HttpServletRequest http) {
        var inscription = service.commencer(requete, http.getRemoteAddr());
        return ResponseEntity.created(URI.create("/inscriptions/" + inscription.id())).body(inscription);
    }

    @PostMapping("/inscriptions/{id}/renvoi")
    Inscription renvoyer(@PathVariable UUID id) {
        return service.renvoyer(id);
    }

    @PostMapping("/inscriptions/{id}/verification")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void verifier(@PathVariable UUID id, @Valid @RequestBody CodeSmsRequete requete) {
        service.verifier(id, requete.code());
    }

    @PostMapping("/inscriptions/{id}/finalisation")
    @ResponseStatus(HttpStatus.CREATED)
    Jetons finaliser(@PathVariable UUID id, @Valid @RequestBody FinalisationRequete requete) {
        return service.finaliser(id, requete.pin(), requete.appareil());
    }
}
