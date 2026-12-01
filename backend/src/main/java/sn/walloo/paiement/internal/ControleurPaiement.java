package sn.walloo.paiement.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.paiement.internal.MessagesPaiement.Moyen;
import sn.walloo.paiement.internal.MessagesPaiement.Paiement;
import sn.walloo.paiement.internal.MessagesPaiement.PaiementDemande;

/** Paiements (api/openapi.yaml, tag Paiement). */
@RestController
class ControleurPaiement {

    private static final int NOTIFICATION_MAX = 16 * 1024;

    private final ServicePaiement service;

    ControleurPaiement(ServicePaiement service) {
        this.service = service;
    }

    /** Moyens autorisés (paramètres de souscription, BO-T6), dans l'ordre de l'énumération. */
    @GetMapping("/moyens-paiement")
    List<Moyen> moyens() {
        return service.moyensAutorises();
    }

    @PostMapping("/souscriptions/devis/{id}/paiements")
    ResponseEntity<Paiement> payer(@PathVariable UUID id,
                                   @RequestHeader(name = "Idempotency-Key", required = false) String cle,
                                   @Valid @RequestBody PaiementDemande demande) {
        if (cle == null || cle.length() < 8 || cle.length() > 64) {
            throw ErreurMetier.surChamp(CodeErreur.REQUETE_INVALIDE, "En-tête Idempotency-Key obligatoire (8 à 64 caractères).",
                    "Idempotency-Key", "8 à 64 caractères");
        }
        var r = service.payer(id, cle, demande);
        return ResponseEntity.status(r.cree() ? HttpStatus.CREATED : HttpStatus.OK).body(r.paiement());
    }

    @GetMapping("/paiements/{id}")
    Paiement lire(@PathVariable UUID id) {
        return service.lireDuClient(id);
    }

    @PostMapping("/paiements/notifications/{prestataire}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void notification(@PathVariable Moyen prestataire, @RequestHeader(name = "X-Walloo-Signature", required = false) String signature,
                      HttpServletRequest requete) throws IOException {
        byte[] corps;
        try (var flux = requete.getInputStream()) {
            corps = flux.readNBytes(NOTIFICATION_MAX + 1);
        }
        if (corps.length > NOTIFICATION_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Notification trop longue.");
        }
        service.traiterNotification(prestataire, corps, signature);
    }

    @PostMapping("/simulateur/paiements/{id}/{issue}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void simuler(@PathVariable UUID id, @PathVariable String issue) {
        switch (issue) {
            case "accepter" -> service.simuler(id, true);
            case "refuser" -> service.simuler(id, false);
            default -> throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Issue inconnue.");
        }
    }
}
