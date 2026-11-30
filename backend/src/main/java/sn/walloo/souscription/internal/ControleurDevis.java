package sn.walloo.souscription.internal;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.souscription.internal.MessagesSouscription.Devis;
import sn.walloo.souscription.internal.MessagesSouscription.DevisDemande;

/** {@code /souscriptions/devis} (api/openapi.yaml, tag Souscription). Compte client connecté. */
@RestController
class ControleurDevis {

    private final ServiceDevis service;

    ControleurDevis(ServiceDevis service) {
        this.service = service;
    }

    @PostMapping("/souscriptions/devis")
    ResponseEntity<Devis> creer(@Valid @RequestBody DevisDemande demande) {
        var devis = service.creer(demande);
        return ResponseEntity.created(URI.create("/souscriptions/devis/" + devis.id())).body(devis);
    }

    @GetMapping("/souscriptions/devis")
    List<Devis> mesDevis() {
        return service.mesDevis();
    }

    @GetMapping("/souscriptions/devis/{id}")
    Devis lire(@PathVariable UUID id) {
        return service.lire(id);
    }
}
