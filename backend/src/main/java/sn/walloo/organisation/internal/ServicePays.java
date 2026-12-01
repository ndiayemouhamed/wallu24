package sn.walloo.organisation.internal;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Pays proposés à la création des opérateurs et des réseaux ({@code organisation.pays}).
 * Tout compte connecté lit la liste ; seul {@code ADMIN_PLATEFORME} active ou désactive un pays.
 */
@Service
class ServicePays {

    record Pays(String code, String libelle, boolean actif) {}

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JournalAudit journal;

    ServicePays(JdbcClient jdbc, UtilisateurCourant utilisateurs, Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Transactional(readOnly = true)
    List<Pays> lister(Boolean actif) {
        utilisateurs.exiger();
        var tous = jdbc.sql("SELECT code, libelle, actif FROM organisation.pays ORDER BY libelle")
                .query((rs, n) -> new Pays(rs.getString("code"), rs.getString("libelle"), rs.getBoolean("actif")))
                .list();
        return actif == null ? tous : tous.stream().filter(p -> p.actif() == actif).toList();
    }

    @Transactional
    Pays modifier(String code, boolean actif) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seul un administrateur plateforme peut activer ou désactiver un pays.");
        }
        var n = jdbc.sql("UPDATE organisation.pays SET actif = :actif, modifie_le = :maintenant WHERE code = :code")
                .param("actif", actif).param("maintenant", horloge.maintenant().atOffset(java.time.ZoneOffset.UTC))
                .param("code", code).update();
        if (n == 0) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Pays introuvable.");
        }
        journal.enregistrer(EvenementAudit.succes(actif ? "ORGANISATION.PAYS_ACTIVE" : "ORGANISATION.PAYS_DESACTIVE")
                .parActeur(u.compteId(), u.operateurId()).surCible("pays", code).avecDetails(Map.of()));
        return lire(code).orElseThrow();
    }

    /**
     * Un opérateur ou un réseau ne peut prendre qu'un pays actif ; il garde son pays actuel
     * même si ce pays a été désactivé depuis.
     */
    void exigerActif(String pays, String paysActuel) {
        if (pays == null || pays.equals(paysActuel)) {
            return;
        }
        if (!lire(pays).map(Pays::actif).orElse(false)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce pays n'est pas activé dans le back office.",
                    "pays", "pays non activé");
        }
    }

    private Optional<Pays> lire(String code) {
        return jdbc.sql("SELECT code, libelle, actif FROM organisation.pays WHERE code = :code").param("code", code)
                .query((rs, n) -> new Pays(rs.getString("code"), rs.getString("libelle"), rs.getBoolean("actif")))
                .optional();
    }
}
