package sn.walloo.souscription.internal;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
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
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.StockageObjets;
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
    private final StockageObjets stockage;
    private final JournalAudit journal;

    ControleurContrats(ServiceContrats service, AttestationPdf attestation, NoteOperationPdf noteOperation, DocumentsContrat documents,
                       StockageObjets stockage, JournalAudit journal) {
        this.service = service;
        this.attestation = attestation;
        this.noteOperation = noteOperation;
        this.documents = documents;
        this.stockage = stockage;
        this.journal = journal;
    }

    @GetMapping("/contrats")
    PageContrats lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                        @RequestParam(required = false) StatutContrat statut, @RequestParam(required = false) String q,
                        @RequestParam(required = false) LocalDate du, @RequestParam(required = false) LocalDate au,
                        @RequestParam(required = false) String compagnie, @RequestParam(required = false) UUID client) {
        return service.lister(page, taille, new ServiceContrats.Filtres(statut, q, du, au, compagnie, client));
    }

    @GetMapping("/contrats/export")
    ResponseEntity<byte[]> exporter(@RequestParam(required = false) StatutContrat statut, @RequestParam(required = false) String q,
                                    @RequestParam(required = false) LocalDate du, @RequestParam(required = false) LocalDate au,
                                    @RequestParam(required = false) String compagnie) {
        var csv = service.exporter(new ServiceContrats.Filtres(statut, q, du, au, compagnie, null)).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("contrats.csv").build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(csv);
    }

    /** Pièces déposées pour le contrat (BO-T7) ; ouverture réservée aux administrateurs et journalisée (BO-D7). */
    @GetMapping("/contrats/{id}/pieces")
    List<MessagesSouscription.PieceDeposee> pieces(@PathVariable UUID id) {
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
