package sn.walloo.simulation.internal;

import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.simulation.internal.MessagesSimulation.Categorie;
import sn.walloo.simulation.internal.MessagesSimulation.PrixMinimums;
import sn.walloo.simulation.internal.MessagesSimulation.Requete;
import sn.walloo.simulation.internal.MessagesSimulation.Resultat;

/**
 * {@code POST /simulations/auto} : public, non enregistré, limité en débit (S1).
 * {@code GET /simulations/auto/prix-minimum} : « à partir de » de l'accueil, public, mis en cache 10 min.
 */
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

    /** Public, mis en cache 5 min : un changement au back office arrive vite dans l'application. */
    @GetMapping("/simulations/auto/categories")
    ResponseEntity<List<Categorie>> categories() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .body(service.categories());
    }

    @GetMapping("/simulations/auto/prix-minimum")
    ResponseEntity<PrixMinimums> prixMinimum(
            @RequestParam(defaultValue = "1") int categorie, @RequestParam List<Integer> puissanceCv) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic())
                .body(service.prixMinimums(categorie, puissanceCv));
    }
}
