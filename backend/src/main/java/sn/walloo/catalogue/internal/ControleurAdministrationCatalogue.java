package sn.walloo.catalogue.internal;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.catalogue.internal.MessagesCatalogue.BrancheAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieCreation;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.GarantieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.LibellesModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.Produit;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitCreation;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitResume;
import sn.walloo.catalogue.internal.MessagesCatalogue.SousBrancheModification;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;

/** {@code /catalogue/**} : administration du catalogue par le back office (api/openapi.yaml, tag Catalogue). */
@RestController
class ControleurAdministrationCatalogue {

    private final ServiceAdministrationCatalogue service;

    ControleurAdministrationCatalogue(ServiceAdministrationCatalogue service) {
        this.service = service;
    }

    // ---------- Compagnies ----------

    @GetMapping("/catalogue/compagnies")
    List<CompagnieAdmin> compagnies() {
        return service.compagnies();
    }

    @PostMapping("/catalogue/compagnies")
    ResponseEntity<CompagnieAdmin> creerCompagnie(@Valid @RequestBody CompagnieCreation saisie) {
        var c = service.creerCompagnie(saisie);
        return ResponseEntity.created(URI.create("/catalogue/compagnies/" + c.code())).body(c);
    }

    @GetMapping("/catalogue/compagnies/{code}")
    CompagnieAdmin compagnie(@PathVariable String code) {
        return service.compagnie(code);
    }

    @PutMapping("/catalogue/compagnies/{code}")
    CompagnieAdmin modifierCompagnie(@PathVariable String code, @Valid @RequestBody CompagnieModification saisie) {
        return service.modifierCompagnie(code, saisie);
    }

    @GetMapping("/catalogue/compagnies/{code}/logo")
    ResponseEntity<byte[]> logo(@PathVariable String code) {
        var image = service.lireLogo(code).orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Aucun logo."));
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(image.type()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline").body(image.contenu());
    }

    @PutMapping(value = "/catalogue/compagnies/{code}/logo",
            consumes = {ServiceAdministrationCatalogue.PNG, ServiceAdministrationCatalogue.JPEG})
    ResponseEntity<Void> deposerLogo(@PathVariable String code, HttpServletRequest requete) throws IOException {
        if (requete.getContentLengthLong() > ServiceAdministrationCatalogue.TAILLE_MAX_LOGO) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Le logo ne doit pas dépasser 1 Mo.");
        }
        byte[] contenu;
        try (var flux = requete.getInputStream()) {
            contenu = flux.readNBytes(ServiceAdministrationCatalogue.TAILLE_MAX_LOGO + 1);
        }
        service.deposerLogo(code, contenu, requete.getContentType());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/catalogue/compagnies/{code}/logo")
    ResponseEntity<Void> supprimerLogo(@PathVariable String code) {
        service.supprimerLogo(code);
        return ResponseEntity.noContent().build();
    }

    // ---------- Catalogue générique ----------

    @GetMapping("/catalogue/branches")
    List<BrancheAdmin> branches() {
        return service.branches();
    }

    @PutMapping("/catalogue/branches/{id}")
    BrancheAdmin modifierBranche(@PathVariable int id, @Valid @RequestBody LibellesModification saisie) {
        return service.modifierBranche(id, saisie);
    }

    @PutMapping("/catalogue/sous-branches/{id}")
    ResponseEntity<Void> modifierSousBranche(@PathVariable int id, @Valid @RequestBody SousBrancheModification saisie) {
        service.modifierSousBranche(id, saisie);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/catalogue/garanties/{code}")
    ResponseEntity<Void> modifierGarantie(@PathVariable String code, @Valid @RequestBody GarantieModification saisie) {
        service.modifierGarantie(code, saisie);
        return ResponseEntity.noContent().build();
    }

    // ---------- Produits ----------

    @GetMapping("/catalogue/produits")
    List<ProduitResume> produits() {
        return service.produits();
    }

    @PostMapping("/catalogue/produits")
    ResponseEntity<Produit> creerProduit(@Valid @RequestBody ProduitCreation saisie) {
        var p = service.creerProduit(saisie);
        return ResponseEntity.created(URI.create("/catalogue/produits/" + p.code())).body(p);
    }

    @GetMapping("/catalogue/produits/{code}")
    Produit produit(@PathVariable String code) {
        return service.produit(code);
    }

    @PutMapping("/catalogue/produits/{code}")
    Produit modifierProduit(@PathVariable String code, @Valid @RequestBody ProduitModification saisie) {
        return service.modifierProduit(code, saisie);
    }
}
