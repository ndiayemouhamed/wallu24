package sn.walloo.souscription.internal;

import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;
import sn.walloo.souscription.internal.MessagesSouscription.Page;
import sn.walloo.souscription.internal.MessagesSouscription.StatutContrat;

/** {@code /contrats} (api/openapi.yaml, tag Contrats). */
@RestController
class ControleurContrats {

    private final ServiceContrats service;
    private final AttestationPdf attestation;
    private final sn.walloo.common.api.StockageObjets stockage;
    private final sn.walloo.common.api.JournalAudit journal;

    ControleurContrats(ServiceContrats service, AttestationPdf attestation, sn.walloo.common.api.StockageObjets stockage,
                       sn.walloo.common.api.JournalAudit journal) {
        this.service = service;
        this.attestation = attestation;
        this.stockage = stockage;
        this.journal = journal;
    }

    @GetMapping("/contrats")
    Page<Contrat> lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                         @RequestParam(required = false) StatutContrat statut,
                         @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate du,
                         @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate au,
                         @RequestParam(required = false) String compagnie, @RequestParam(required = false) String q,
                         @RequestParam(required = false) UUID client) {
        return service.lister(page, taille, new ServiceContrats.Filtres(statut, du, au, compagnie, q, client));
    }

    /** Export CSV (BO-T7), mêmes filtres que la liste. */
    @GetMapping(value = "/contrats/export", produces = "text/csv")
    ResponseEntity<byte[]> exporter(@RequestParam(required = false) StatutContrat statut,
                                    @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate du,
                         @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate au,
                                    @RequestParam(required = false) String compagnie, @RequestParam(required = false) String q) {
        var csv = service.exporter(new ServiceContrats.Filtres(statut, du, au, compagnie, q, null));
        // BOM UTF-8 : accents lisibles dans Excel.
        var octets = ("\uFEFF" + csv).getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("contrats.csv").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store").body(octets);
    }

    @GetMapping("/contrats/{id}/pieces")
    java.util.List<MessagesSouscription.PieceDeposee> pieces(@PathVariable UUID id) {
        return service.pieces(id);
    }

    @GetMapping("/contrats/{id}/pieces/{type}")
    ResponseEntity<byte[]> piece(@PathVariable UUID id, @PathVariable MessagesSouscription.TypePiece type) {
        var f = service.piece(id, type, stockage, journal);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(f.type()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline").header(HttpHeaders.CACHE_CONTROL, "no-store").body(f.contenu());
    }

    @GetMapping("/contrats/{id}")
    Contrat lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    @GetMapping("/contrats/{id}/attestation")
    ResponseEntity<byte[]> attestation(@PathVariable UUID id) {
        var ligne = service.trouver(id);
        if (!ligne.attestationDisponible()) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "L'attestation sera disponible quand le contrat sera actif.");
        }
        var pdf = attestation.generer(service.contrat(ligne));
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename("attestation-" + ligne.numero() + ".pdf").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(pdf);
    }
}
