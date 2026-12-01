package sn.walloo.pricing.internal;

import jakarta.validation.Valid;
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
import sn.walloo.pricing.internal.MessagesTarifs.CompagnieTarifs;
import sn.walloo.pricing.internal.MessagesTarifs.Controle;
import sn.walloo.pricing.internal.MessagesTarifs.NouvelleVersion;
import sn.walloo.pricing.internal.MessagesTarifs.Publication;
import sn.walloo.pricing.internal.MessagesTarifs.Version;
import sn.walloo.pricing.internal.MessagesTarifs.VersionModification;
import sn.walloo.pricing.internal.MessagesTarifs.VersionResume;

/** {@code /tarifs/**} : versions de tarif des compagnies, pour le back office (api/openapi.yaml, tag Tarifs). */
@RestController
class ControleurTarifs {

    private final ServiceVersionsTarifs service;

    ControleurTarifs(ServiceVersionsTarifs service) {
        this.service = service;
    }

    @GetMapping("/tarifs/compagnies")
    List<CompagnieTarifs> compagnies() {
        return service.compagnies();
    }

    @GetMapping("/tarifs/compagnies/{code}/versions")
    List<VersionResume> versions(@PathVariable String code) {
        return service.versions(code);
    }

    @PostMapping("/tarifs/compagnies/{code}/versions")
    ResponseEntity<Version> creer(@PathVariable String code, @Valid @RequestBody(required = false) NouvelleVersion demande) {
        var v = service.creerBrouillon(code, demande);
        return ResponseEntity.created(URI.create("/tarifs/versions/" + v.id())).body(v);
    }

    @GetMapping("/tarifs/versions/{id}")
    Version version(@PathVariable UUID id) {
        return service.version(id);
    }

    @PutMapping("/tarifs/versions/{id}")
    Version modifier(@PathVariable UUID id, @Valid @RequestBody VersionModification modification) {
        return service.modifier(id, modification);
    }

    @DeleteMapping("/tarifs/versions/{id}")
    ResponseEntity<Void> abandonner(@PathVariable UUID id) {
        service.abandonner(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/tarifs/versions/{id}/controle")
    Controle controler(@PathVariable UUID id) {
        return service.controler(id);
    }

    @PostMapping("/tarifs/versions/{id}/publication")
    Version publier(@PathVariable UUID id, @Valid @RequestBody Publication publication) {
        return service.publier(id, publication);
    }
}
