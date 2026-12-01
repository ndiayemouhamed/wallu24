package sn.walloo.souscription.internal;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.Function;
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
import sn.walloo.souscription.internal.MessagesSouscription.PageContrats;
import sn.walloo.souscription.internal.MessagesSouscription.StatutContrat;

/** {@code /contrats} (api/openapi.yaml, tag Contrats). */
@RestController
class ControleurContrats {

    private final ServiceContrats service;
    private final AttestationPdf attestation;
    private final NoteOperationPdf noteOperation;
    private final DocumentsContrat documents;

    ControleurContrats(ServiceContrats service, AttestationPdf attestation, NoteOperationPdf noteOperation, DocumentsContrat documents) {
        this.service = service;
        this.attestation = attestation;
        this.noteOperation = noteOperation;
        this.documents = documents;
    }

    @GetMapping("/contrats")
    PageContrats lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                        @RequestParam(required = false) StatutContrat statut, @RequestParam(required = false) String q,
                        @RequestParam(required = false) LocalDate du, @RequestParam(required = false) LocalDate au) {
        return service.lister(page, taille, new ServiceContrats.Filtres(statut, q, du, au));
    }

    @GetMapping("/contrats/export")
    ResponseEntity<byte[]> exporter(@RequestParam(required = false) StatutContrat statut, @RequestParam(required = false) String q,
                                    @RequestParam(required = false) LocalDate du, @RequestParam(required = false) LocalDate au) {
        var csv = service.exporter(new ServiceContrats.Filtres(statut, q, du, au)).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("contrats.csv").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(csv);
    }

    @GetMapping("/contrats/{id}")
    Contrat lire(@PathVariable UUID id) {
        return service.lire(id);
    }

    @GetMapping("/contrats/{id}/attestation")
    ResponseEntity<byte[]> attestation(@PathVariable UUID id) {
        return document(id, "attestation", d -> attestation.generer(d));
    }

    @GetMapping("/contrats/{id}/note-operation")
    ResponseEntity<byte[]> noteOperation(@PathVariable UUID id) {
        return document(id, "note-operation", d -> noteOperation.generer(d));
    }

    /** Documents du contrat : disponibles une fois le contrat payé (actif ou expiré). */
    private ResponseEntity<byte[]> document(UUID id, String nom, Function<DocumentsContrat.Donnees, byte[]> rendu) {
        var ligne = service.trouver(id);
        if (!ligne.attestationDisponible()) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Ce document sera disponible quand le contrat sera actif.");
        }
        var pdf = rendu.apply(documents.donnees(service.contrat(ligne)));
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename(nom + "-" + ligne.numero() + ".pdf").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(pdf);
    }
}
