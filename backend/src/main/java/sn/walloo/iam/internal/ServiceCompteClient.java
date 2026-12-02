package sn.walloo.iam.internal;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.CompteClientSupprime;
import sn.walloo.iam.internal.CompteJdbc.Compte;
import sn.walloo.iam.internal.MessagesCompte.AppareilConnecte;

/**
 * Ce que le client règle lui-même dans les paramètres de l'application : code secret,
 * appareils connectés, suppression du compte.
 *
 * <p>Chaque action sensible redemande le code secret. Un code faux compte comme un échec de
 * connexion : au bout de {@code echecsAvantBlocage}, le compte est bloqué et toutes ses
 * connexions sont fermées (A2).
 */
@Service
class ServiceCompteClient {

    static final String ACTION_CODE_CHANGE = "IAM.CODE_SECRET_CHANGE";
    static final String ACTION_APPAREIL_DECONNECTE = "IAM.APPAREIL_DECONNECTE";
    static final String ACTION_COMPTE_SUPPRIME = "IAM.COMPTE_SUPPRIME";

    private final CompteJdbc comptes;
    private final SessionJdbc sessions;
    private final PasswordEncoder encodeur;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final ProprietesSecurite proprietes;
    private final ApplicationEventPublisher evenements;

    ServiceCompteClient(CompteJdbc comptes, SessionJdbc sessions, PasswordEncoder encodeur, Horloge horloge,
                        JournalAudit journal, ProprietesSecurite proprietes, ApplicationEventPublisher evenements) {
        this.comptes = comptes;
        this.sessions = sessions;
        this.encodeur = encodeur;
        this.horloge = horloge;
        this.journal = journal;
        this.proprietes = proprietes;
        this.evenements = evenements;
    }

    /** Vérifie le code secret (activation de Face ID / empreinte) ; mêmes règles d'échec que la connexion. */
    @Transactional(noRollbackFor = ErreurMetier.class)
    void verifierCodeSecret(UUID compteId, String pin) {
        verifierPin(compteId, pin);
    }

    /** Nouveau code secret ; les autres appareils sont déconnectés, celui-ci reste connecté. */
    @Transactional(noRollbackFor = ErreurMetier.class)
    void changerCodeSecret(UUID compteId, UUID session, String pinActuel, String nouveauPin) {
        var compte = verifierPin(compteId, pinActuel);
        if (nouveauPin.equals(pinActuel)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Choisissez un code différent de l'actuel.",
                    "nouveauPin", "identique au code actuel");
        }
        if (ServiceInscription.tropSimple(nouveauPin)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce code secret est trop simple.",
                    "nouveauPin", "trop simple : évitez les chiffres identiques ou qui se suivent");
        }
        var maintenant = horloge.maintenant();
        comptes.changerPin(compte.id(), encodeur.encode(nouveauPin), maintenant);
        var fermes = sessions.revoquerSauf(compte.id(), session, maintenant);
        journal.enregistrer(EvenementAudit.succes(ACTION_CODE_CHANGE).parActeur(compte.id(), null)
                .avecDetails(Map.of("appareilsDeconnectes", fermes)));
    }

    @Transactional(readOnly = true)
    List<AppareilConnecte> appareils(UUID compteId, UUID session) {
        return sessions.appareils(compteId, horloge.maintenant()).stream()
                .map(a -> new AppareilConnecte(a.famille(), a.appareil(), a.connecteLe(), a.derniereActivite(),
                        a.famille().equals(session)))
                .toList();
    }

    /** Ferme une connexion du compte ; 404 si elle n'est pas à lui ou déjà fermée. */
    @Transactional
    void deconnecterAppareil(UUID compteId, UUID famille) {
        if (sessions.revoquerFamilleDuCompte(compteId, famille, horloge.maintenant()) == 0) {
            throw new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Cet appareil n'est plus connecté.");
        }
        journal.enregistrer(EvenementAudit.succes(ACTION_APPAREIL_DECONNECTE).parActeur(compteId, null)
                .surCible("refresh_token_famille", famille.toString()));
    }

    @Transactional
    int deconnecterAutres(UUID compteId, UUID session) {
        var fermes = sessions.revoquerSauf(compteId, session, horloge.maintenant());
        if (fermes > 0) {
            journal.enregistrer(EvenementAudit.succes(ACTION_APPAREIL_DECONNECTE).parActeur(compteId, null)
                    .avecDetails(Map.of("appareilsDeconnectes", fermes)));
        }
        return fermes;
    }

    /**
     * Suppression du compte par le client : numéro libéré, code effacé, toutes les connexions fermées.
     * Les contrats sont archivés par la souscription ({@link CompteClientSupprime}).
     */
    @Transactional(noRollbackFor = ErreurMetier.class)
    void supprimer(UUID compteId, String pin) {
        var compte = verifierPin(compteId, pin);
        if (!comptes.profils(compte.id()).contains(ServiceInscription.PROFIL_CLIENT)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seul un compte client peut être supprimé depuis l'application.");
        }
        var maintenant = horloge.maintenant();
        sessions.revoquerSauf(compte.id(), null, maintenant);
        comptes.supprimer(compte.id(), maintenant);
        evenements.publishEvent(new CompteClientSupprime(compte.id(), maintenant));
        journal.enregistrer(EvenementAudit.succes(ACTION_COMPTE_SUPPRIME).parActeur(compte.id(), null)
                .surCible("compte", compte.id().toString()));
    }

    /** Compte mobile actif dont le code secret est bon ; sinon compte l'échec (et bloque au 3ᵉ). */
    private Compte verifierPin(UUID compteId, String pin) {
        var maintenant = horloge.maintenant();
        var compte = comptes.parIdPourMiseAJour(compteId)
                .filter(c -> c.statut() == CompteJdbc.Statut.ACTIF && c.pinHash() != null)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.ACCES_REFUSE, "Réservé aux comptes de l'application mobile."));
        if (compte.bloqueA(maintenant)) {
            throw incorrect();
        }
        if (encodeur.matches(pin, compte.pinHash())) {
            comptes.reinitialiserEchecs(compte.id(), maintenant);
            return compte;
        }
        var echecs = compte.echecsConsecutifs() + 1;
        if (echecs >= proprietes.echecsAvantBlocage()) {
            var jusqua = maintenant.plus(proprietes.dureeBlocage());
            comptes.enregistrerEchec(compte.id(), 0, jusqua, maintenant);
            sessions.revoquerSauf(compte.id(), null, maintenant);
            journal.enregistrer(EvenementAudit.echec(ServiceAuthentification.ACTION_BLOCAGE).parActeur(compte.id(), null)
                    .avecDetails(Map.of("jusqua", jusqua.toString(), "echecs", echecs, "depuis", "PARAMETRES")));
        } else {
            comptes.enregistrerEchec(compte.id(), echecs, null, maintenant);
        }
        throw incorrect();
    }

    private static ErreurMetier incorrect() {
        return ErreurMetier.surChamp(CodeErreur.CODE_SECRET_INCORRECT, "Code secret incorrect.", "pin",
                "incorrect ; après 3 erreurs, le compte est bloqué 15 minutes");
    }
}
