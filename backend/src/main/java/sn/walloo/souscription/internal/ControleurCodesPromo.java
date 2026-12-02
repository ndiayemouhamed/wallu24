package sn.walloo.souscription.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.souscription.internal.ServiceCodesPromo.Ajout;
import sn.walloo.souscription.internal.ServiceCodesPromo.CodeClient;
import sn.walloo.souscription.internal.ServiceCodesPromo.CodePromo;
import sn.walloo.souscription.internal.ServiceCodesPromo.Parrainage;
import sn.walloo.souscription.internal.ServiceCodesPromo.ReglagesParrainage;

/**
 * Codes promo et parrainage : {@code /me/codes-promo}, {@code /me/parrainage} (client) ;
 * {@code /contenus/codes-promo}, {@code /contenus/parrainage} (back office, permission
 * {@value #PERMISSION} « Gérer les promotions », ou la plateforme).
 */
@RestController
class ControleurCodesPromo {

    static final String PERMISSION = "42gp";

    record SaisieCode(@NotBlank @Size(max = 40) String code) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record ReponseAjout(String type, String message, CodeClient code) {}

    record SaisieCodePromo(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9-]{3,30}$", message = "3 à 30 lettres, chiffres ou tirets") String code,
            @NotBlank @Size(max = 80) String libelle,
            @NotNull @Min(1) @Max(100) Integer pourcentage,
            @NotNull LocalDate debut,
            @NotNull LocalDate fin,
            @Min(1) Integer maxUtilisations,
            @NotNull Boolean actif,
            @PositiveOrZero Integer version) {}

    record SaisieParrainage(@NotNull @Min(1) @Max(100) Integer pourcentage, @NotNull @Min(1) @Max(365) Integer validiteJours) {}

    private final ServiceCodesPromo service;
    private final UtilisateurCourant utilisateurs;

    ControleurCodesPromo(ServiceCodesPromo service, UtilisateurCourant utilisateurs) {
        this.service = service;
        this.utilisateurs = utilisateurs;
    }

    // ---------- Client ----------

    @GetMapping("/me/codes-promo")
    List<CodeClient> mesCodes() {
        return service.codesDuClient(client().compteId());
    }

    @PostMapping("/me/codes-promo")
    @ResponseStatus(HttpStatus.CREATED)
    ReponseAjout ajouter(@Valid @RequestBody SaisieCode saisie) {
        Ajout a = service.ajouter(client().compteId(), saisie.code());
        return new ReponseAjout(a.type(), a.message(), a.code());
    }

    @GetMapping("/me/parrainage")
    Parrainage parrainage() {
        return service.parrainage(client().compteId());
    }

    // ---------- Back office ----------

    @GetMapping("/contenus/codes-promo")
    List<CodePromo> lister() {
        backOffice();
        return service.lister();
    }

    @PostMapping("/contenus/codes-promo")
    @ResponseStatus(HttpStatus.CREATED)
    CodePromo creer(@Valid @RequestBody SaisieCodePromo s) {
        var u = backOffice();
        return service.creer(s.code(), s.libelle(), s.pourcentage(), s.debut(), s.fin(), s.maxUtilisations(), s.actif(), u.compteId());
    }

    @PutMapping("/contenus/codes-promo/{code}")
    CodePromo modifier(@PathVariable String code, @Valid @RequestBody SaisieCodePromo s) {
        var u = backOffice();
        if (!ServiceCodesPromo.normaliser(s.code()).equals(ServiceCodesPromo.normaliser(code))) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Le code ne peut pas être changé.", "code", "non modifiable");
        }
        if (s.version() == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Version manquante.", "version", "obligatoire");
        }
        return service.modifier(ServiceCodesPromo.normaliser(code), s.libelle(), s.pourcentage(), s.debut(), s.fin(),
                s.maxUtilisations(), s.actif(), s.version(), u.compteId());
    }

    @GetMapping("/contenus/parrainage")
    ReglagesParrainage reglages() {
        backOffice();
        return service.reglagesParrainage();
    }

    @PutMapping("/contenus/parrainage")
    ReglagesParrainage modifierReglages(@Valid @RequestBody SaisieParrainage s) {
        var u = backOffice();
        return service.modifierReglages(s.pourcentage(), s.validiteJours(), u.compteId());
    }

    private Utilisateur client() {
        var u = utilisateurs.exiger();
        if (!u.profils().contains(ServiceDevis.PROFIL_CLIENT)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Réservé aux clients de l'application.");
        }
        return u;
    }

    private Utilisateur backOffice() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas gérer les codes promo.");
        }
        return u;
    }
}
