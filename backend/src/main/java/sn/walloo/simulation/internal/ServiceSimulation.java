package sn.walloo.simulation.internal;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import sn.walloo.catalogue.api.Catalogue;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.simulation.internal.MessagesSimulation.CompagnieRef;
import sn.walloo.simulation.internal.MessagesSimulation.Frais;
import sn.walloo.simulation.internal.MessagesSimulation.GarantieRef;
import sn.walloo.simulation.internal.MessagesSimulation.Ligne;
import sn.walloo.simulation.internal.MessagesSimulation.Offre;
import sn.walloo.simulation.internal.MessagesSimulation.Requete;
import sn.walloo.simulation.internal.MessagesSimulation.Resultat;
import sn.walloo.simulation.internal.MessagesSimulation.StatutLigne;

/**
 * Simulation Auto : contrôle des règles métier, puis une offre par compagnie.
 *
 * <p>Pour chaque garantie demandée : {@code NON_ACCORDEE} si la compagnie ne l'accorde pas
 * (catalogue, T10), sinon {@code ACCORDEE} avec son montant, ou {@code NON_DISPONIBLE} si
 * aucune règle de calcul n'existe (T2). Rien n'est enregistré (S1).
 */
@Service
class ServiceSimulation {

    static final String BRANCHE = "AUTO";
    static final String DEVISE = "XOF";

    private final Catalogue catalogue;
    private final BaremesRc baremes;
    private final MoteurTarification moteur;
    private final Horloge horloge;

    ServiceSimulation(Catalogue catalogue, BaremesRc baremes, MoteurTarification moteur, Horloge horloge) {
        this.catalogue = catalogue;
        this.baremes = baremes;
        this.moteur = moteur;
        this.horloge = horloge;
    }

    Resultat simuler(Requete r) {
        var brancheId = catalogue.brancheProposee(BRANCHE)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.GARANTIE_INCONNUE, "L'assurance Auto n'est pas proposée."));
        Map<String, Catalogue.GarantieVue> garanties = catalogue.garantiesActives(brancheId).stream()
                .collect(Collectors.toMap(Catalogue.GarantieVue::code, Function.identity(), (a, b) -> a, LinkedHashMap::new));

        var demandees = r.garanties().stream().map(String::strip).toList();
        if (new HashSet<>(demandees).size() != demandees.size()) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Une garantie est demandée deux fois.",
                    "garanties", "chaque garantie ne peut figurer qu'une fois");
        }
        var inconnues = demandees.stream().filter(g -> !garanties.containsKey(g)).toList();
        if (!inconnues.isEmpty()) {
            throw ErreurMetier.surChamp(CodeErreur.GARANTIE_INCONNUE, "Garantie inconnue : " + String.join(", ", inconnues) + ".",
                    "garanties", "codes possibles : " + String.join(", ", garanties.keySet()));
        }
        var obligatoires = garanties.values().stream().filter(Catalogue.GarantieVue::obligatoire)
                .map(Catalogue.GarantieVue::code).filter(g -> !demandees.contains(g)).toList();
        if (!obligatoires.isEmpty()) {
            throw ErreurMetier.surChamp(CodeErreur.GARANTIE_RC_OBLIGATOIRE,
                    "La responsabilité civile est obligatoire.", "garanties", "doit contenir " + String.join(", ", obligatoires));
        }

        var categorie = "CAT" + r.vehicule().categorie();
        if (!baremes.categorieCouverte(categorie)) {
            throw ErreurMetier.surChamp(CodeErreur.CATEGORIE_NON_SUPPORTEE,
                    "Aucun barème n'existe pour cette catégorie de véhicule.", "vehicule.categorie",
                    "valeur reçue " + r.vehicule().categorie() + ", aucun barème");
        }
        if (r.dateDebut().isBefore(horloge.aujourdhui())) {
            throw ErreurMetier.surChamp(CodeErreur.DATE_DEBUT_INVALIDE,
                    "La garantie ne peut pas commencer avant aujourd'hui.", "dateDebut",
                    "au plus tôt " + horloge.aujourdhui() + " (fuseau " + horloge.fuseau() + ")");
        }

        var compagnies = compagnies(r.compagnies());
        var v = r.vehicule();
        var vehicule = new MoteurTarification.Vehicule(categorie, v.energie(), v.puissanceFiscaleCv(), v.remorque(),
                v.valeurNeuve(), v.valeurDeclaree());
        var offres = new ArrayList<Offre>();
        for (var c : compagnies) {
            offres.add(offre(c, vehicule, demandees, garanties, r.dureeMois()));
        }
        return new Resultat(horloge.maintenant(), r.dateDebut(), r.dureeMois(), DEVISE, List.copyOf(offres));
    }

    private Offre offre(Catalogue.CompagnieVue compagnie, MoteurTarification.Vehicule vehicule, List<String> demandees,
                        Map<String, Catalogue.GarantieVue> garanties, int dureeMois) {
        var accordees = demandees.stream().filter(g -> catalogue.garantieAccordee(compagnie.code(), g)).toList();
        var calcul = moteur.calculer(compagnie.code(), vehicule, accordees, dureeMois);
        Map<String, MoteurTarification.Ligne> parGarantie = calcul.lignes().stream()
                .collect(Collectors.toMap(MoteurTarification.Ligne::garantie, Function.identity()));

        var lignes = new ArrayList<Ligne>();
        for (var code : demandees) {
            var ref = new GarantieRef(code, garanties.get(code).libelle());
            var l = parGarantie.get(code);
            if (l == null) {
                lignes.add(new Ligne(ref, StatutLigne.NON_ACCORDEE, null));
            } else if (l.statut() == MoteurTarification.Statut.CALCULEE) {
                lignes.add(new Ligne(ref, StatutLigne.ACCORDEE, l.montant()));
            } else {
                lignes.add(new Ligne(ref, StatutLigne.NON_DISPONIBLE, null));
            }
        }
        var frais = calcul.frais().stream().map(f -> new Frais(f.code(), f.libelle(), f.montant())).toList();
        var complete = lignes.stream().allMatch(l -> l.statut() == StatutLigne.ACCORDEE);
        return new Offre(new CompagnieRef(compagnie.code(), compagnie.nom()), List.copyOf(lignes),
                calcul.totalGaranties(), frais, calcul.totalFrais(), calcul.total(), complete);
    }

    /** Compagnies demandées (toutes connues et actives, sinon 422) ou toutes les compagnies actives. */
    private List<Catalogue.CompagnieVue> compagnies(List<String> filtre) {
        var actives = catalogue.compagniesProposant(BRANCHE);
        if (filtre == null || filtre.isEmpty()) {
            return actives;
        }
        var codes = filtre.stream().map(String::strip).collect(Collectors.toCollection(java.util.LinkedHashSet::new));
        var connues = actives.stream().map(Catalogue.CompagnieVue::code).collect(Collectors.toSet());
        var inconnues = codes.stream().filter(c -> !connues.contains(c)).toList();
        if (!inconnues.isEmpty()) {
            throw ErreurMetier.surChamp(CodeErreur.COMPAGNIE_INCONNUE, "Compagnie inconnue : " + String.join(", ", inconnues) + ".",
                    "compagnies", "codes possibles : " + String.join(", ", connues.stream().sorted().toList()));
        }
        return actives.stream().filter(c -> codes.contains(c.code())).toList();
    }
}
