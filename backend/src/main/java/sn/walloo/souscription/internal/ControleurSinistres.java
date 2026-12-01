package sn.walloo.souscription.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.souscription.internal.MessagesSinistres.PageSinistres;
import sn.walloo.souscription.internal.MessagesSinistres.Sinistre;
import sn.walloo.souscription.internal.MessagesSinistres.SinistreDemande;
import sn.walloo.souscription.internal.MessagesSinistres.StatutSinistre;
import sn.walloo.souscription.internal.MessagesSinistres.SuiviDemande;

/**
 * {@code /contrats/{id}/sinistres} et {@code /sinistres} (api/openapi.yaml, tag Sinistres). Le client déclare et
 * ajoute ses photos ; le back office (40gs ou plateforme) consulte et suit.
 */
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
    PageSinistres lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                         @RequestParam(required = false) StatutSinistre statut, @RequestParam(required = false) String q) {
        return service.lister(page, taille, statut, q);
    }

    @GetMapping("/sinistres/{id}")
    Sinistre lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    @PostMapping("/sinistres/{id}/suivi")
    Sinistre suivre(@PathVariable UUID id, @Valid @RequestBody SuiviDemande demande) {
        return service.suivre(id, demande);
    }

    @GetMapping("/sinistres/{id}/photos/{photo}")
    ResponseEntity<byte[]> photo(@PathVariable UUID id, @PathVariable UUID photo) {
        var o = service.photo(id, photo);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(o.typeContenu()))
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePrivate()).body(o.contenu());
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
