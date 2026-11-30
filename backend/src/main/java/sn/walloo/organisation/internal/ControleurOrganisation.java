package sn.walloo.organisation.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.groups.Default;
import java.io.IOException;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.organisation.internal.MessagesOrganisation.Creation;
import sn.walloo.organisation.internal.MessagesOrganisation.Modification;
import sn.walloo.organisation.internal.MessagesOrganisation.Operateur;
import sn.walloo.organisation.internal.MessagesOrganisation.OperateurSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.Page;
import sn.walloo.organisation.internal.MessagesOrganisation.Reseau;
import sn.walloo.organisation.internal.MessagesOrganisation.ReseauSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.Statut;
import sn.walloo.organisation.internal.OrganisationJdbc.Table;

/** {@code /operateurs}, {@code /reseaux}, leurs logos et les frais d'opération (api/openapi.yaml, tag Organisation). */
@RestController
class ControleurOrganisation {

    private final ServiceOrganisation service;
    private final ServiceLogos logos;
    private final ServiceFraisOperation fraisOperation;

    ControleurOrganisation(ServiceOrganisation service, ServiceLogos logos, ServiceFraisOperation fraisOperation) {
        this.service = service;
        this.logos = logos;
        this.fraisOperation = fraisOperation;
    }

    // ---------- Opérateurs ----------

    @GetMapping("/operateurs")
    Page<Operateur> listerOperateurs(@RequestParam(required = false) Integer page,
                                     @RequestParam(required = false) Integer taille,
                                     @RequestParam(required = false) String tri,
                                     @RequestParam(required = false) Statut statut,
                                     @RequestParam(required = false) String q) {
        return service.listerOperateurs(ParametresListe.valider(page, taille, tri, statut, q));
    }

    @PostMapping("/operateurs")
    ResponseEntity<Operateur> creerOperateur(@Valid @RequestBody OperateurSaisie saisie) {
        var cree = service.creerOperateur(saisie);
        return ResponseEntity.created(URI.create("/operateurs/" + cree.id())).body(cree);
    }

    @GetMapping("/operateurs/{id}")
    Operateur lireOperateur(@PathVariable UUID id) {
        return service.lireOperateur(id);
    }

    @PutMapping("/operateurs/{id}")
    Operateur modifierOperateur(@PathVariable UUID id,
                                @Validated({Default.class, Modification.class}) @RequestBody OperateurSaisie saisie) {
        return service.modifierOperateur(id, saisie);
    }

    @GetMapping("/operateurs/{id}/logo")
    ResponseEntity<byte[]> lireLogoOperateur(@PathVariable UUID id) {
        return image(logos.lire(Table.OPERATEUR, id));
    }

    @PutMapping(value = "/operateurs/{id}/logo", consumes = {ServiceLogos.PNG, ServiceLogos.JPEG, ServiceLogos.SVG})
    ResponseEntity<Void> deposerLogoOperateur(@PathVariable UUID id, HttpServletRequest requete) throws IOException {
        logos.deposer(Table.OPERATEUR, id, corps(requete), requete.getContentType());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/operateurs/{id}/logo")
    ResponseEntity<Void> supprimerLogoOperateur(@PathVariable UUID id) {
        logos.supprimer(Table.OPERATEUR, id);
        return ResponseEntity.noContent().build();
    }

    // ---------- Réseaux ----------

    // ---------- Frais d'opération (lot 2) ----------

    @GetMapping("/operateurs/{id}/frais-operation")
    MessagesOrganisation.TauxFraisOperation lireFraisOperation(@PathVariable UUID id) {
        return new MessagesOrganisation.TauxFraisOperation(fraisOperation.lire(id));
    }

    @PutMapping("/operateurs/{id}/frais-operation")
    MessagesOrganisation.TauxFraisOperation modifierFraisOperation(
            @PathVariable UUID id, @Validated @RequestBody MessagesOrganisation.TauxFraisOperation saisie) {
        return new MessagesOrganisation.TauxFraisOperation(fraisOperation.modifier(id, saisie.taux()));
    }

    @GetMapping("/reseaux")
    Page<Reseau> listerReseaux(@RequestParam(required = false) Integer page,
                               @RequestParam(required = false) Integer taille,
                               @RequestParam(required = false) String tri,
                               @RequestParam(required = false) Statut statut,
                               @RequestParam(required = false) String q,
                               @RequestParam(required = false) UUID operateurId) {
        return service.listerReseaux(ParametresListe.valider(page, taille, tri, statut, q), operateurId);
    }

    @PostMapping("/reseaux")
    ResponseEntity<Reseau> creerReseau(@Validated({Default.class, Creation.class}) @RequestBody ReseauSaisie saisie) {
        var cree = service.creerReseau(saisie);
        return ResponseEntity.created(URI.create("/reseaux/" + cree.id())).body(cree);
    }

    @GetMapping("/reseaux/{id}")
    Reseau lireReseau(@PathVariable UUID id) {
        return service.lireReseau(id);
    }

    @PutMapping("/reseaux/{id}")
    Reseau modifierReseau(@PathVariable UUID id,
                          @Validated({Default.class, Modification.class}) @RequestBody ReseauSaisie saisie) {
        return service.modifierReseau(id, saisie);
    }

    @GetMapping("/reseaux/{id}/logo")
    ResponseEntity<byte[]> lireLogoReseau(@PathVariable UUID id) {
        return image(logos.lire(Table.RESEAU, id));
    }

    @PutMapping(value = "/reseaux/{id}/logo", consumes = {ServiceLogos.PNG, ServiceLogos.JPEG, ServiceLogos.SVG})
    ResponseEntity<Void> deposerLogoReseau(@PathVariable UUID id, HttpServletRequest requete) throws IOException {
        logos.deposer(Table.RESEAU, id, corps(requete), requete.getContentType());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/reseaux/{id}/logo")
    ResponseEntity<Void> supprimerLogoReseau(@PathVariable UUID id) {
        logos.supprimer(Table.RESEAU, id);
        return ResponseEntity.noContent().build();
    }

    // ---------- Outils ----------

    /** Lit au plus 1 Mo + 1 octet : au-delà, 413 sans charger tout le fichier. */
    private static byte[] corps(HttpServletRequest requete) throws IOException {
        if (requete.getContentLengthLong() > ServiceLogos.TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Le logo ne doit pas dépasser 1 Mo.");
        }
        try (var flux = requete.getInputStream()) {
            return flux.readNBytes(ServiceLogos.TAILLE_MAX + 1);
        }
    }

    private static ResponseEntity<byte[]> image(java.util.Optional<ServiceLogos.Image> image) {
        if (image.isEmpty()) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Aucun logo.");
        }
        var i = image.get();
        var reponse = ResponseEntity.ok().contentType(MediaType.parseMediaType(i.type()));
        if (ServiceLogos.SVG.equals(i.type())) {
            // Défense en profondeur si le SVG est ouvert directement dans un navigateur.
            reponse.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
        }
        return reponse.header(HttpHeaders.CONTENT_DISPOSITION, "inline").body(i.contenu());
    }
}
