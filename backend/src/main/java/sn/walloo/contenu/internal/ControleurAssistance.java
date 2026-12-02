package sn.walloo.contenu.internal;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.Parametres;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Coordonnées du service client affichées dans l'application (Paramètres › Service client) :
 * lecture publique ({@code /assistance}), réglage dans le back office avec la permission
 * « Gérer les promotions » ({@value ControleurPromotions#PERMISSION}) ou la plateforme.
 * Un champ vide n'est pas affiché dans l'application.
 */
@RestController
class ControleurAssistance {

    static final String TELEPHONE = "assistance.telephone";
    static final String WHATSAPP = "assistance.whatsapp";
    static final String HORAIRES = "assistance.horaires";
    private static final String E164 = "^(\\+[1-9][0-9]{7,14})?$";

    /** Vue publique ; un champ absent n'est pas réglé. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Assistance(String telephone, String whatsapp, String horaires) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record AssistanceBackOffice(String telephone, String whatsapp, String horaires, Instant modifieLe) {}

    record Saisie(
            @Pattern(regexp = E164, message = "doit être au format international (+221...)") String telephone,
            @Pattern(regexp = E164, message = "doit être au format international (+221...)") String whatsapp,
            @Size(max = 120) String horaires) {}

    private final Parametres parametres;
    private final UtilisateurCourant utilisateurs;
    private final JournalAudit journal;

    ControleurAssistance(Parametres parametres, UtilisateurCourant utilisateurs, JournalAudit journal) {
        this.parametres = parametres;
        this.utilisateurs = utilisateurs;
        this.journal = journal;
    }

    @GetMapping("/assistance")
    @Transactional(readOnly = true)
    Assistance lire() {
        return new Assistance(valeur(TELEPHONE), valeur(WHATSAPP), valeur(HORAIRES));
    }

    @GetMapping("/contenus/assistance")
    @Transactional(readOnly = true)
    AssistanceBackOffice lireBackOffice() {
        exiger();
        return vue();
    }

    @PutMapping("/contenus/assistance")
    @Transactional
    AssistanceBackOffice modifier(@Valid @RequestBody Saisie saisie) {
        var u = exiger();
        parametres.ecrire(TELEPHONE, nettoyer(saisie.telephone()), u.compteId());
        parametres.ecrire(WHATSAPP, nettoyer(saisie.whatsapp()), u.compteId());
        parametres.ecrire(HORAIRES, nettoyer(saisie.horaires()), u.compteId());
        journal.enregistrer(EvenementAudit.succes("CONTENU.ASSISTANCE_MODIFIEE").parActeur(u.compteId(), u.operateurId())
                .avecDetails(Map.of("telephone", nettoyer(saisie.telephone()), "whatsapp", nettoyer(saisie.whatsapp()))));
        return vue();
    }

    private AssistanceBackOffice vue() {
        var modifie = parametres.lire(TELEPHONE).map(Parametres.Valeur::modifieLe).orElse(null);
        return new AssistanceBackOffice(valeur(TELEPHONE), valeur(WHATSAPP), valeur(HORAIRES), modifie);
    }

    private String valeur(String cle) {
        var v = parametres.texte(cle, "").strip();
        return v.isEmpty() ? null : v;
    }

    private static String nettoyer(String v) {
        return v == null ? "" : v.strip();
    }

    private Utilisateur exiger() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(ControleurPromotions.PERMISSION)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas régler le service client.");
        }
        return u;
    }
}
