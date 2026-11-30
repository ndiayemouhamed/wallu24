package sn.walloo.simulation.internal;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.simulation.internal.MessagesSimulation.Requete;
import sn.walloo.simulation.internal.MessagesSimulation.Resultat;

/** {@code POST /simulations/auto} : public, non enregistré, limité en débit (S1). */
@RestController
class ControleurSimulation {

    private final ServiceSimulation service;

    ControleurSimulation(ServiceSimulation service) {
        this.service = service;
    }

    @PostMapping("/simulations/auto")
    Resultat simuler(@Valid @RequestBody Requete requete) {
        return service.simuler(requete);
    }
}
