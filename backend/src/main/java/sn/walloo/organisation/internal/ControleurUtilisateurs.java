package sn.walloo.organisation.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.iam.api.AdministrationComptes;
import sn.walloo.iam.api.AdministrationComptes.CompteBackOffice;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Utilisateurs du back office (BO-T10). Permission {@value #PERMISSION} « Administrer les comptes
 * utilisateurs ». Attribution des profils existants seulement (BO-D4), un profil par compte :
 * <ul>
 *   <li>la plateforme crée des administrateurs plateforme (sans opérateur) et des comptes d'opérateur ;</li>
 *   <li>un administrateur d'opérateur crée, dans son opérateur, administrateurs et gestionnaires ;</li>
 *   <li>un gestionnaire d'opérateur, des gestionnaires seulement.</li>
 * </ul>
 * Personne ne modifie son propre profil ni ne désactive son propre compte.
 */
@RestController
class ControleurUtilisateurs {

    static final String PERMISSION = "48au";
    static final String ADMIN_PLATEFORME = "ADMIN_PLATEFORME";
    static final String ADMIN_OPERATEUR = "ADMIN_OPERATEUR";
    static final String GESTIONNAIRE_OPERATEUR = "GESTIONNAIRE_OPERATEUR";

    record ProfilAttribuable(String code, String libelle, boolean avecOperateur) {}

    record UtilisateurBackOffice(UUID id, String login, String nom, String email, UUID operateurId, String operateurNom, String profil,
                        boolean actif, Instant creeLe) {}

    record PageUtilisateurs(List<UtilisateurBackOffice> contenu, int page, int taille, long totalElements, int totalPages) {}

    record Creation(@NotBlank @Pattern(regexp = "^[a-z][a-z0-9._-]{2,63}$", message = "minuscules, chiffres, point, tiret ; 3 à 64 caractères") String login,
                    @Size(max = 120) String nom, @Email @Size(max = 254) String email, @NotBlank String profil, UUID operateurId) {}

    record Modification(@Size(max = 120) String nom, @Email @Size(max = 254) String email, @NotBlank String profil,
                        @NotNull Boolean actif) {}

    /** Le mot de passe provisoire n'est rendu qu'une fois : à transmettre à la personne. */
    record AvecMotDePasse(UtilisateurBackOffice utilisateur, String motDePasseProvisoire) {}

    private static final List<ProfilAttribuable> PROFILS = List.of(
            new ProfilAttribuable(ADMIN_PLATEFORME, "Administrateur plateforme", false),
            new ProfilAttribuable(ADMIN_OPERATEUR, "Administrateur d'opérateur", true),
            new ProfilAttribuable(GESTIONNAIRE_OPERATEUR, "Gestionnaire d'opérateur", true));

    private final AdministrationComptes comptes;
    private final UtilisateurCourant utilisateurs;
    private final OrganisationJdbc organisation;

    ControleurUtilisateurs(AdministrationComptes comptes, UtilisateurCourant utilisateurs, OrganisationJdbc organisation) {
        this.comptes = comptes;
        this.utilisateurs = utilisateurs;
        this.organisation = organisation;
    }

    @GetMapping("/utilisateurs/profils")
    List<ProfilAttribuable> profils() {
        return attribuables(exiger());
    }

    @GetMapping("/utilisateurs")
    @Transactional(readOnly = true)
    PageUtilisateurs lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                            @RequestParam(required = false) String q) {
        var u = exiger();
        var p = page == null ? 0 : page;
        var t = taille == null ? 20 : taille;
        if (p < 0 || t < 1 || t > 100) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.", p < 0 ? "page" : "taille",
                    p < 0 ? "doit être positif ou nul" : "entre 1 et 100");
        }
        var r = comptes.lister(u.porteeGlobale(), u.operateurId(), q, p, t);
        return new PageUtilisateurs(r.contenu().stream().map(this::vue).toList(), p, t, r.total(), (int) ((r.total() + t - 1) / t));
    }

    @GetMapping("/utilisateurs/{id}")
    @Transactional(readOnly = true)
    UtilisateurBackOffice lire(@PathVariable UUID id) {
        return vue(visible(exiger(), id));
    }

    @PostMapping("/utilisateurs")
    @Transactional
    ResponseEntity<AvecMotDePasse> creer(@Valid @RequestBody Creation s) {
        var u = exiger();
        var profil = profilAutorise(u, s.profil());
        UUID operateur;
        if (!profil.avecOperateur()) {
            if (s.operateurId() != null) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Un administrateur plateforme n'a pas d'opérateur.", "operateurId", "à laisser vide");
            }
            operateur = null;
        } else {
            operateur = u.porteeGlobale() ? s.operateurId() : u.operateurId();
            if (operateur == null || organisation.operateur(operateur).isEmpty()) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Choisissez l'opérateur du compte.", "operateurId", "opérateur inconnu");
            }
            if (!u.porteeGlobale() && s.operateurId() != null && !s.operateurId().equals(u.operateurId())) {
                throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Vous ne créez des comptes que dans votre opérateur.");
            }
        }
        if (comptes.loginPris(s.login())) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce login est déjà utilisé.", "login", "valeur déjà utilisée");
        }
        var cree = comptes.creer(operateur, s.login(), vide(s.nom()), vide(s.email()), profil.code(), u.compteId());
        return ResponseEntity.created(URI.create("/utilisateurs/" + cree.compte().id()))
                .body(new AvecMotDePasse(vue(cree.compte()), cree.motDePasseProvisoire()));
    }

    @PutMapping("/utilisateurs/{id}")
    @Transactional
    UtilisateurBackOffice modifier(@PathVariable UUID id, @Valid @RequestBody Modification s) {
        var u = exiger();
        var compte = visible(u, id);
        var profil = profilAutorise(u, s.profil());
        var actuel = compte.profils().isEmpty() ? null : compte.profils().get(0);
        if (actuel != null && !actuel.equals(profil.code())) {
            profilAutorise(u, actuel);   // on ne retire pas un profil qu'on ne pourrait pas attribuer
        }
        if (profil.avecOperateur() != (compte.operateurId() != null)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce profil ne convient pas à ce compte.", "profil",
                    compte.operateurId() == null ? "compte sans opérateur" : "compte rattaché à un opérateur");
        }
        if (id.equals(u.compteId()) && (!s.actif() || !profil.code().equals(actuel))) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Vous ne pouvez ni désactiver votre compte ni changer votre profil.");
        }
        return vue(comptes.modifier(id, vide(s.nom()), vide(s.email()), profil.code(), s.actif(), u.compteId()));
    }

    @PostMapping("/utilisateurs/{id}/mot-de-passe")
    @Transactional
    AvecMotDePasse reinitialiser(@PathVariable UUID id) {
        var u = exiger();
        var compte = visible(u, id);
        if (!compte.profils().isEmpty()) {
            profilAutorise(u, compte.profils().get(0));
        }
        var motDePasse = comptes.reinitialiserMotDePasse(id, u.compteId());
        return new AvecMotDePasse(vue(comptes.lire(id).orElseThrow()), motDePasse);
    }

    // ---------- Règles ----------

    private Utilisateur exiger() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && (!u.aPermission(PERMISSION) || u.operateurId() == null)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas gérer les utilisateurs du back office.");
        }
        return u;
    }

    static List<ProfilAttribuable> attribuables(Utilisateur u) {
        if (u.porteeGlobale()) {
            return PROFILS;
        }
        if (u.profils().contains(ADMIN_OPERATEUR)) {
            return PROFILS.stream().filter(ProfilAttribuable::avecOperateur).toList();
        }
        return PROFILS.stream().filter(p -> p.code().equals(GESTIONNAIRE_OPERATEUR)).toList();
    }

    private static ProfilAttribuable profilAutorise(Utilisateur u, String code) {
        return attribuables(u).stream().filter(p -> p.code().equals(code)).findFirst().orElseThrow(() ->
                PROFILS.stream().anyMatch(p -> p.code().equals(code))
                        ? new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas attribuer ce profil.")
                        : ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Profil inconnu.", "profil", "profil du back office attendu"));
    }

    private CompteBackOffice visible(Utilisateur u, UUID id) {
        return comptes.lire(id).filter(c -> u.porteeGlobale() || (c.operateurId() != null && c.operateurId().equals(u.operateurId())))
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Utilisateur introuvable."));
    }

    private UtilisateurBackOffice vue(CompteBackOffice c) {
        var nomOperateur = c.operateurId() == null ? null : organisation.operateur(c.operateurId()).map(o -> o.saisie().nom()).orElse(null);
        return new UtilisateurBackOffice(c.id(), c.login(), c.nom(), c.email(), c.operateurId(), nomOperateur,
                c.profils().isEmpty() ? null : c.profils().get(0), c.actif(), c.creeLe());
    }

    private static String vide(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }
}
