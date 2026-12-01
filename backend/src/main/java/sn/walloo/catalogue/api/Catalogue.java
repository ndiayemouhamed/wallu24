package sn.walloo.catalogue.api;

import java.util.List;
import java.util.Optional;

/** Lecture du catalogue par les autres modules (simulation). */
public interface Catalogue {

    record GarantieVue(String code, String libelle, String description, boolean obligatoire) {}

    /** @param telephone numéro du service client, facultatif (« Appeler Allianz ») */
    record CompagnieVue(String code, String nom, @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) String telephone) {}

    /** Identifiant de la branche de ce type si elle est proposée (C3), ex. « AUTO ». */
    Optional<Integer> brancheProposee(String type);

    /** Garanties génériques actives de la branche, dans l'ordre du catalogue. */
    List<GarantieVue> garantiesActives(int brancheId);

    List<CompagnieVue> compagniesActives();

    /** Compagnies actives dont le produit de cette branche (ex. « AUTO ») est actif (BO-T2). */
    List<CompagnieVue> compagniesProposant(String typeBranche);

    /** La compagnie accorde-t-elle cette garantie (garanties.json) ? Sinon : NON_ACCORDEE (T10). */
    boolean garantieAccordee(String compagnie, String garantie);
}
