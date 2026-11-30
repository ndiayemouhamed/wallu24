package sn.walloo.iam.internal;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;

/**
 * Crée le premier compte {@code ADMIN_PLATEFORME} (login + mot de passe) au démarrage, si
 * {@code walloo.securite.administrateur-initial} est renseigné et que ce login n'existe pas encore.
 * Sans effet ensuite : changer la variable ne modifie pas un compte existant.
 * S'exécute après la synchronisation du référentiel des droits (le profil doit exister).
 */
@Component
@Order(10)
class InitialisationAdministrateur implements ApplicationRunner {

    static final String PROFIL = "ADMIN_PLATEFORME";
    static final String ACTION_AUDIT = "IAM.COMPTE_CREE";
    static final int LONGUEUR_MIN_MOT_DE_PASSE = 12;

    private static final Logger LOG = LoggerFactory.getLogger(InitialisationAdministrateur.class);

    private final ProprietesSecurite proprietes;
    private final CompteJdbc comptes;
    private final PasswordEncoder encodeur;
    private final JournalAudit journal;

    InitialisationAdministrateur(ProprietesSecurite proprietes, CompteJdbc comptes, PasswordEncoder encodeur,
                                 JournalAudit journal) {
        this.proprietes = proprietes;
        this.comptes = comptes;
        this.encodeur = encodeur;
        this.journal = journal;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        var initial = proprietes.administrateurInitial();
        if (initial == null || !initial.renseigne()) {
            return;
        }
        var login = initial.login().strip();
        if (initial.motDePasse().length() < LONGUEUR_MIN_MOT_DE_PASSE) {
            throw new IllegalStateException("WALLOO_ADMIN_MOT_DE_PASSE : " + LONGUEUR_MIN_MOT_DE_PASSE
                    + " caractères minimum (A4)");
        }
        if (comptes.loginExiste(login)) {
            return;
        }
        var id = comptes.creer(null, null, null, login, encodeur.encode(initial.motDePasse()));
        comptes.attribuerProfil(id, PROFIL);
        journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT).surCible("account", id.toString())
                .avecDetails(Map.of("profil", PROFIL, "origine", "administrateur-initial")));
        LOG.info("Compte {} créé pour le login « {} »", PROFIL, login);
    }
}
