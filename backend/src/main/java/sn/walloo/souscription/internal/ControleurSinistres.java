package sn.walloo.souscription.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.souscription.internal.MessagesSinistres.Sinistre;
import sn.walloo.souscription.internal.MessagesSinistres.SinistreDemande;

/** {@code /contrats/{id}/sinistres} et {@code /sinistres} (api/openapi.yaml, tag Sinistres). Compte client connecté. */
@RestController
class ControleurSinistres {

    private final ServiceSinistres service;

    ControleurSinistres(ServiceSinistres service) {
        this.service = service;
    }

    @PostMapping("/contrats/{id}/sinistres")
    ResponseEntity<Sinistre> declarer(@PathVariable UUID id, @Valid @RequestBody SinistreDemande demande) {
        var sinistre = service.declarer(id, demande);
        return ResponseEntity.created(URI.create("/sinistres/" + sinistre.id())).body(sinistre);
    }

    @GetMapping("/sinistres")
    List<Sinistre> lister() {
        return service.lister();
    }

    @GetMapping("/sinistres/{id}")
    Sinistre lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    @PostMapping(value = "/sinistres/{id}/photos", consumes = {ServicePieces.JPEG, ServicePieces.PNG})
    ResponseEntity<Void> ajouterPhoto(@PathVariable UUID id, HttpServletRequest requete) throws IOException {
        if (requete.getContentLengthLong() > ServicePieces.TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "La photo ne doit pas dépasser 5 Mo.");
        }
        byte[] contenu;
        try (var flux = requete.getInputStream()) {
            contenu = flux.readNBytes(ServicePieces.TAILLE_MAX + 1);
        }
        service.ajouterPhoto(id, contenu, requete.getContentType());
        return ResponseEntity.noContent().build();
    }
}
