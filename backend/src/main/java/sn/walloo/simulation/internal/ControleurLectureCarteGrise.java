package sn.walloo.simulation.internal;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * {@code POST /simulations/carte-grise/lecture} : photos du recto et du verso, champs lus en retour.
 * Public comme la simulation, rien n'est enregistré, limité en débit par {@link LimiteurSimulations}.
 */
@RestController
class ControleurLectureCarteGrise {

    private final ServiceLectureCarteGrise service;

    ControleurLectureCarteGrise(ServiceLectureCarteGrise service) {
        this.service = service;
    }

    @PostMapping(path = "/simulations/carte-grise/lecture", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    CarteGriseLue lire(@RequestPart("recto") MultipartFile recto, @RequestPart("verso") MultipartFile verso) {
        return service.lire(recto, verso);
    }
}
