package sn.walloo.souscription.internal;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.souscription.internal.MessagesObjets.Objet;
import sn.walloo.souscription.internal.MessagesObjets.ObjetDemande;

/** {@code /objets} (api/openapi.yaml, tag Objets). Compte client connecté. */
@RestController
class ControleurObjets {

    private final ServiceObjets service;

    ControleurObjets(ServiceObjets service) {
        this.service = service;
    }

    @GetMapping("/objets")
    List<Objet> lister() {
        return service.lister();
    }

    @PostMapping("/objets")
    ResponseEntity<Objet> ajouter(@Valid @RequestBody ObjetDemande demande) {
        var objet = service.ajouter(demande);
        return ResponseEntity.created(URI.create("/objets/" + objet.id())).body(objet);
    }

    @GetMapping("/objets/{id}")
    Objet lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    @PutMapping("/objets/{id}")
    Objet modifier(@PathVariable UUID id, @Valid @RequestBody ObjetDemande demande) {
        return service.modifier(id, demande);
    }
}
