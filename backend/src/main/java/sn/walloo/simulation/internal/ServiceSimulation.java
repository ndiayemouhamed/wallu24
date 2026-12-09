package sn.walloo.simulation.internal;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import sn.walloo.catalogue.api.Catalogue;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Duree;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.simulation.internal.MessagesSimulation.Categorie;
import sn.walloo.simulation.internal.MessagesSimulation.CompagnieRef;
import sn.walloo.simulation.internal.MessagesSimulation.Frais;
import sn.walloo.simulation.internal.MessagesSimulation.GarantieRef;
import sn.walloo.simulation.internal.MessagesSimulation.Ligne;
import sn.walloo.simulation.internal.MessagesSimulation.Offre;
import sn.walloo.simulation.internal.MessagesSimulation.PrixMinimum;
import sn.walloo.simulation.internal.MessagesSimulation.PrixMinimums;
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
        exigerCategorieProposee(categorie, "vehicule.categorie", r.vehicule().categorie());
        if (MoteurTarification.CATEGORIE_MOTO.equals(categorie) && r.vehicule().cylindreeCm3() == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE,
                    "La cylindrée est obligatoire pour une moto.", "vehicule.cylindreeCm3",
                    "obligatoire en catégorie 5, en cm³ (carte grise)");
        }
        if (r.dateDebut().isBefore(horloge.aujourdhui())) {
            throw ErreurMetier.surChamp(CodeErreur.DATE_DEBUT_INVALIDE,
                    "La garantie ne peut pas commencer avant aujourd'hui.", "dateDebut",
                    "au plus tôt " + horloge.aujourdhui() + " (fuseau " + horloge.fuseau() + ")");
        }

        var duree = duree(r);

        var compagnies = compagnies(r.compagnies());
        if (r.compagnies() == null || r.compagnies().isEmpty()) {
            // Sans liste demandée : seules les compagnies qui tarifent la catégorie (une compagnie
            // qui n'assure que les motos n'apparaît pas pour une voiture, et inversement).
            compagnies = compagnies.stream().filter(c -> baremes.compagnieCouvre(c.code(), categorie)).toList();
        }
        var v = r.vehicule();
        var vehicule = new MoteurTarification.Vehicule(categorie, v.energie(), v.puissanceFiscaleCv(), v.remorque(),
                v.valeurNeuve(), v.valeurDeclaree(), v.engin(), v.cylindreeCm3());
        var offres = new ArrayList<Offre>();
        for (var c : compagnies) {
            offres.add(offre(c, vehicule, demandees, garanties, duree));
        }
        return new Resultat(horloge.maintenant(), r.dateDebut(), duree.mois(), DEVISE, List.copyOf(offres),
                duree.fin(r.dateDebut()), duree.jours());
    }

    /**
     * Durée demandée : {@code dateFin} au jour près (de 1 à 12 mois après le début), sinon
     * {@code dureeMois}. Prix au prorata des jours au-delà des mois entiers (décision du 09/12/2026).
     */
    static Duree duree(Requete r) {
        if (r.dateFin() == null) {
            if (r.dureeMois() == null) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Indiquez la durée ou la date de fin.",
                        "dureeMois", "obligatoire sans dateFin");
            }
            return Duree.enMois(r.dureeMois());
        }
        var min = Duree.finApresMois(r.dateDebut(), 1);
        var max = Duree.finApresMois(r.dateDebut(), Duree.MOIS_MAX);
        if (r.dateFin().isBefore(min) || r.dateFin().isAfter(max)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE,
                    "La garantie dure au moins un mois et au plus douze mois.", "dateFin",
                    "entre " + min + " et " + max);
        }
        return Duree.entre(r.dateDebut(), r.dateFin());
    }

    private Offre offre(Catalogue.CompagnieVue compagnie, MoteurTarification.Vehicule vehicule, List<String> demandees,
                        Map<String, Catalogue.GarantieVue> garanties, Duree duree) {
        var accordees = demandees.stream().filter(g -> catalogue.garantieAccordee(compagnie.code(), g)).toList();
        var calcul = moteur.calculer(compagnie.code(), vehicule, accordees, duree);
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

    /** Énergies retenues pour « à partir de » : celles de presque toutes les voitures du parc. */
    static final List<Energie> ENERGIES_COURANTES = List.of(Energie.ESSENCE, Energie.DIESEL);

    /**
     * « À partir de » de l'accueil : pour chaque puissance demandée, la prime la plus basse parmi les
     * compagnies actives (essence ou gazole), garanties obligatoires seules, 12 mois, frais compris.
     * Une puissance sans aucun tarif calculable est absente de la réponse.
     */
    PrixMinimums prixMinimums(int categorie, List<Integer> puissances) {
        if (categorie < 1 || categorie > 5) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Catégorie invalide.", "categorie", "entre 1 et 5");
        }
        if (puissances.isEmpty() || puissances.size() > 10
                || puissances.stream().anyMatch(p -> p == null || p < 1 || p > BaremesRc.PUISSANCE_MAX_BAREME)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Puissance invalide.", "puissanceCv",
                    "1 à 10 valeurs, chacune entre 1 et " + BaremesRc.PUISSANCE_MAX_BAREME + " CV");
        }
        var brancheId = catalogue.brancheProposee(BRANCHE)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.GARANTIE_INCONNUE, "L'assurance Auto n'est pas proposée."));
        var code = "CAT" + categorie;
        exigerCategorieProposee(code, "categorie", categorie);
        var obligatoires = catalogue.garantiesActives(brancheId).stream()
                .filter(Catalogue.GarantieVue::obligatoire).map(Catalogue.GarantieVue::code).toList();
        var compagnies = catalogue.compagniesProposant(BRANCHE);
        var prix = new ArrayList<PrixMinimum>();
        for (var cv : puissances.stream().distinct().sorted().toList()) {
            OptionalLong min = OptionalLong.empty();
            for (var c : compagnies) {
                if (!obligatoires.stream().allMatch(g -> catalogue.garantieAccordee(c.code(), g))) {
                    continue;
                }
                for (var energie : ENERGIES_COURANTES) {
                    var calcul = moteur.calculer(c.code(), new MoteurTarification.Vehicule(code, energie, cv, false, 0, 0), obligatoires, 12);
                    var complet = calcul.lignes().size() == obligatoires.size()
                            && calcul.lignes().stream().allMatch(l -> l.statut() == MoteurTarification.Statut.CALCULEE);
                    if (complet && (min.isEmpty() || calcul.total() < min.getAsLong())) {
                        min = OptionalLong.of(calcul.total());
                    }
                }
            }
            if (min.isPresent()) {
                prix.add(new PrixMinimum(cv, min.getAsLong()));
            }
        }
        return new PrixMinimums(categorie, 12, DEVISE, List.copyOf(prix));
    }

    /**
     * Catégories de véhicule de l'assurance Auto pour l'application : celles actives au back office,
     * dans l'ordre du catalogue ; disponibles si un barème RC existe (sinon « Bientôt »).
     */
    List<Categorie> categories() {
        return catalogue.categoriesActives(BRANCHE).stream()
                .map(c -> new Categorie(numero(c.categorie()), c.categorie(), c.titre(), c.sousTitre(), c.libelle(),
                        baremes.categorieCouverte(c.categorie())))
                .toList();
    }

    /** 422 si la catégorie est désactivée au back office ou n'a pas de barème. */
    private void exigerCategorieProposee(String code, String champ, int valeur) {
        if (catalogue.categoriesActives(BRANCHE).stream().noneMatch(c -> c.categorie().equals(code))) {
            throw ErreurMetier.surChamp(CodeErreur.CATEGORIE_NON_SUPPORTEE,
                    "Cette catégorie de véhicule n'est pas proposée.", champ, "valeur reçue " + valeur + ", catégorie inactive");
        }
        if (!baremes.categorieCouverte(code)) {
            throw ErreurMetier.surChamp(CodeErreur.CATEGORIE_NON_SUPPORTEE,
                    "Aucun barème n'existe pour cette catégorie de véhicule.", champ, "valeur reçue " + valeur + ", aucun barème");
        }
    }

    private static int numero(String categorie) {
        return Integer.parseInt(categorie.substring(3));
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
