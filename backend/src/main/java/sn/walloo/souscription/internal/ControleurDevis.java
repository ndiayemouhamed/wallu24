package sn.walloo.souscription.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.souscription.internal.MessagesSouscription.Devis;
import sn.walloo.souscription.internal.MessagesSouscription.DevisDemande;
import sn.walloo.souscription.internal.MessagesSouscription.TypePiece;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;

/** {@code /souscriptions/devis} (api/openapi.yaml, tag Souscription). Compte client connecté. */
@RestController
class ControleurDevis {

    private final ServiceDevis service;
    private final ServicePieces pieces;

    ControleurDevis(ServiceDevis service, ServicePieces pieces) {
        this.service = service;
        this.pieces = pieces;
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

    @DeleteMapping("/souscriptions/devis/{id}")
    ResponseEntity<Void> supprimer(@PathVariable UUID id) {
        service.masquer(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping(value = "/souscriptions/devis/{id}/pieces/{type}",
            consumes = {ServicePieces.JPEG, ServicePieces.PNG, ServicePieces.PDF})
    ResponseEntity<Void> deposerPiece(@PathVariable UUID id, @PathVariable TypePiece type, HttpServletRequest requete)
            throws IOException {
        if (requete.getContentLengthLong() > ServicePieces.TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "La pièce ne doit pas dépasser 5 Mo.");
        }
        byte[] contenu;
        try (var flux = requete.getInputStream()) {
            contenu = flux.readNBytes(ServicePieces.TAILLE_MAX + 1);
        }
        pieces.deposer(id, type, contenu, requete.getContentType());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/souscriptions/devis/{id}/pieces/{type}")
    ResponseEntity<Void> retirerPiece(@PathVariable UUID id, @PathVariable TypePiece type) {
        pieces.retirer(id, type);
        return ResponseEntity.noContent().build();
    }
}
