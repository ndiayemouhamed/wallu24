package sn.walloo.catalogue.internal;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.catalogue.api.Catalogue.CompagnieVue;
import sn.walloo.catalogue.api.Catalogue.GarantieVue;
import sn.walloo.catalogue.internal.CatalogueJdbc.BrancheVue;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;

/** Lecture publique du catalogue (nécessaire à la simulation sans compte, S1). */
@RestController
class ControleurCatalogue {

    private final CatalogueJdbc catalogue;

    ControleurCatalogue(CatalogueJdbc catalogue) {
        this.catalogue = catalogue;
    }

    @GetMapping("/branches")
    List<BrancheVue> branches() {
        return catalogue.branchesProposees();
    }

    /** 404 si la branche n'existe pas ou n'est pas proposée (C3). */
    @GetMapping("/branches/{id}/garanties")
    List<GarantieVue> garanties(@PathVariable int id) {
        if (catalogue.branchesProposees().stream().noneMatch(b -> b.id() == id)) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Branche introuvable.");
        }
        return catalogue.garantiesActives(id);
    }

    @GetMapping("/compagnies")
    List<CompagnieVue> compagnies() {
        return catalogue.compagniesActives();
    }
}
