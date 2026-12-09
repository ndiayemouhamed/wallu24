package sn.walloo.simulation.internal;

import java.util.List;
import org.springframework.stereotype.Component;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;
import sn.walloo.simulation.api.SimulateurAuto;
import sn.walloo.simulation.internal.MessagesSimulation.Requete;

/** {@link SimulateurAuto} : la simulation restreinte à une compagnie. */
@Component
class SimulateurAutoImpl implements SimulateurAuto {

    private final ServiceSimulation simulation;

    SimulateurAutoImpl(ServiceSimulation simulation) {
        this.simulation = simulation;
    }

    @Override
    public Offre calculer(Demande d) {
        var v = d.vehicule();
        var requete = new Requete(
                // MessagesSimulation.Vehicule, pas SimulateurAuto.Vehicule (type hérité de l'interface).
                new MessagesSimulation.Vehicule(v.categorie(), Energie.valueOf(v.energie()), v.puissanceFiscaleCv(), v.remorque(),
                        v.nombrePlaces(), v.valeurNeuve(), v.valeurDeclaree(), v.cylindreeCm3(),
                        v.engin() == null ? null : Engin.valueOf(v.engin())),
                d.garanties(), d.dureeMois(), d.dateDebut(), List.of(d.compagnie()), d.dateFin());
        var resultat = simulation.simuler(requete);
        var o = resultat.offres().getFirst();
        return new Offre(o.compagnie().code(), o.compagnie().nom(),
                o.lignes().stream().map(l -> new LigneGarantie(l.garantie().code(), l.garantie().libelle(), l.statut().name(), l.montant())).toList(),
                o.totalPrimeGaranties(),
                o.frais().stream().map(f -> new LigneFrais(f.code(), f.libelle(), f.montant())).toList(),
                o.totalFrais(), o.totalPrime(), o.complete(),
                resultat.dureeMois(), resultat.dureeJours(), resultat.dateFin());
    }
}
