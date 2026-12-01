package sn.walloo.organisation.internal;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.organisation.internal.ServicePays.Pays;

/** {@code /pays} (api/openapi.yaml, tag Organisation). */
@RestController
class ControleurPays {

    record PaysActivation(@NotNull Boolean actif) {}

    private final ServicePays service;

    ControleurPays(ServicePays service) {
        this.service = service;
    }

    @GetMapping("/pays")
    List<Pays> lister(@RequestParam(required = false) Boolean actif) {
        return service.lister(actif);
    }

    @PutMapping("/pays/{code}")
    Pays modifier(@PathVariable String code, @Validated @RequestBody PaysActivation saisie) {
        return service.modifier(code, saisie.actif());
    }
}
