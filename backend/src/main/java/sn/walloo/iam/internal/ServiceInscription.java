package sn.walloo.iam.internal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.EnvoiCode;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.internal.InscriptionJdbc.Enregistrement;
import sn.walloo.iam.internal.MessagesAuthentification.Jetons;
import sn.walloo.iam.internal.MessagesInscription.Inscription;
import sn.walloo.iam.internal.MessagesInscription.InscriptionRequete;

/**
 * Inscription d'un client depuis le mobile (questions-ouvertes I1 à I5) : identité, code de
 * 6 chiffres (10 minutes, 5 essais, 3 renvois espacés d'au moins 60 secondes), puis code secret.
 *
 * <p>Le code n'est jamais stocké en clair (empreinte SHA-256 salée par l'identifiant de
 * l'inscription) et comparé en temps constant. Les échecs lèvent {@link ErreurMetier} sans annuler
 * la transaction : les essais consommés doivent rester consommés.
 */
@Service
class ServiceInscription {

    static final String PROFIL_CLIENT = "CLIENT";
    static final Duration VALIDITE_CODE = Duration.ofMinutes(10);
    static final Duration DELAI_RENVOI = Duration.ofSeconds(60);
    static final int ESSAIS = 5;
    static final int RENVOIS = 3;
    static final int PAR_NUMERO_ET_HEURE = 3;
    static final int PAR_ADRESSE_ET_HEURE = 20;

    static final String ACTION_DEBUT = "IAM.INSCRIPTION_COMMENCEE";
    static final String ACTION_VERIFICATION = "IAM.INSCRIPTION_VERIFIEE";
    static final String ACTION_FIN = "IAM.INSCRIPTION_TERMINEE";

    private static final String MESSAGE_EXPIREE = "Ce code n'est plus valable. Recommencez l'inscription.";

    private final InscriptionJdbc inscriptions;
    private final CompteJdbc comptes;
    private final ServiceAuthentification authentification;
    private final PasswordEncoder encodeur;
    private final EnvoiCode envoiCode;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final SecureRandom aleatoire = new SecureRandom();

    ServiceInscription(InscriptionJdbc inscriptions, CompteJdbc comptes, ServiceAuthentification authentification,
                       PasswordEncoder encodeur, EnvoiCode envoiCode, Horloge horloge, JournalAudit journal) {
        this.inscriptions = inscriptions;
        this.comptes = comptes;
        this.authentification = authentification;
        this.encodeur = encodeur;
        this.envoiCode = envoiCode;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Transactional
    Inscription commencer(InscriptionRequete requete, String ip) {
        var maintenant = horloge.maintenant();
        if (comptes.telephoneExiste(requete.telephone())) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce numéro a déjà un compte : connectez-vous.",
                    "telephone", "a déjà un compte");
        }
        var ilYAUneHeure = maintenant.minus(Duration.ofHours(1));
        if (inscriptions.depuisTelephone(requete.telephone(), ilYAUneHeure) >= PAR_NUMERO_ET_HEURE
                || (ip != null && inscriptions.depuisAdresse(ip, ilYAUneHeure) >= PAR_ADRESSE_ET_HEURE)) {
            throw ErreurMetier.tropDeRequetes("Trop de demandes de code. Réessayez dans une heure.", 3600);
        }
        var id = UUID.randomUUID();
        var code = nouveauCode();
        inscriptions.inserer(id, requete, ip, empreinte(id, code), maintenant.plus(VALIDITE_CODE), ESSAIS, RENVOIS, maintenant);
        var envoi = envoiCode.envoyer(requete.telephone(), requete.email(), code);
        journal.enregistrer(EvenementAudit.succes(ACTION_DEBUT).surCible("inscription", id.toString()).depuis(ip, null)
                .avecDetails(Map.of("canal", envoi.canal().name())));
        return reponse(id, requete.telephone(), envoi, code, maintenant.plus(VALIDITE_CODE), maintenant, RENVOIS, maintenant);
    }

    @Transactional
    Inscription renvoyer(UUID id) {
        var maintenant = horloge.maintenant();
        var e = enCours(id, maintenant);
        if (e.verifieeLe() != null) {
            throw new ErreurMetier(CodeErreur.INSCRIPTION_EXPIREE, "Ce numéro est déjà vérifié : choisissez votre code secret.");
        }
        var possibleLe = e.dernierEnvoiLe().plus(DELAI_RENVOI);
        if (maintenant.isBefore(possibleLe)) {
            throw ErreurMetier.tropDeRequetes("Attendez avant de demander un nouveau code.",
                    Duration.between(maintenant, possibleLe).toSeconds() + 1);
        }
        if (e.renvoisRestants() == 0) {
            throw ErreurMetier.tropDeRequetes("Plus de nouveau code possible. Recommencez l'inscription dans une heure.", 3600);
        }
        var code = nouveauCode();
        var expire = maintenant.plus(VALIDITE_CODE);
        inscriptions.nouveauCode(id, empreinte(id, code), expire, ESSAIS, e.renvoisRestants() - 1, maintenant);
        var envoi = envoiCode.envoyer(e.telephone(), e.email(), code);
        return reponse(id, e.telephone(), envoi, code, expire, maintenant, e.renvoisRestants() - 1, maintenant);
    }

    @Transactional(noRollbackFor = ErreurMetier.class)
    void verifier(UUID id, String code) {
        var maintenant = horloge.maintenant();
        var e = enCours(id, maintenant);
        if (e.verifieeLe() != null) {
            return; // idempotent : un second appel avec le même code ne coûte rien
        }
        if (e.essaisRestants() == 0) {
            throw new ErreurMetier(CodeErreur.INSCRIPTION_EXPIREE, MESSAGE_EXPIREE);
        }
        if (!MessageDigest.isEqual(e.codeEmpreinte().getBytes(StandardCharsets.US_ASCII),
                empreinte(id, code).getBytes(StandardCharsets.US_ASCII))) {
            var restants = e.essaisRestants() - 1;
            inscriptions.enregistrerEssaiFaux(id, restants);
            if (restants == 0) {
                throw new ErreurMetier(CodeErreur.INSCRIPTION_EXPIREE, "Code faux 5 fois. Recommencez l'inscription.");
            }
            throw new ErreurMetier(CodeErreur.CODE_SMS_INVALIDE, restants == 1
                    ? "Code incorrect. Il vous reste 1 essai." : "Code incorrect. Il vous reste " + restants + " essais.");
        }
        inscriptions.marquerVerifiee(id, maintenant, maintenant.plus(VALIDITE_CODE));
        journal.enregistrer(EvenementAudit.succes(ACTION_VERIFICATION).surCible("inscription", id.toString()));
    }

    @Transactional
    Jetons finaliser(UUID id, String pin, String appareil) {
        var maintenant = horloge.maintenant();
        var e = enCours(id, maintenant);
        if (e.verifieeLe() == null) {
            throw new ErreurMetier(CodeErreur.INSCRIPTION_NON_VERIFIEE, "Saisissez d'abord le code reçu par SMS.");
        }
        if (tropSimple(pin)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce code secret est trop simple.",
                    "pin", "trop simple : évitez les chiffres identiques ou qui se suivent");
        }
        UUID compte;
        try {
            compte = comptes.creer(null, e.telephone(), encodeur.encode(pin), null, null);
        } catch (DuplicateKeyException doublon) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce numéro a déjà un compte : connectez-vous.",
                    "telephone", "a déjà un compte");
        }
        comptes.attribuerProfil(compte, PROFIL_CLIENT);
        inscriptions.creerClient(compte, e);
        inscriptions.marquerFinalisee(id, compte, maintenant);
        journal.enregistrer(EvenementAudit.succes(ACTION_FIN).parActeur(compte, null)
                .surCible("inscription", id.toString()).avecDetails(Map.of("type", e.type().name())));
        return authentification.ouvrirSession(compte, appareil);
    }

    /** Inscription existante, non terminée et dont le code (ou la vérification) n'a pas expiré. */
    private Enregistrement enCours(UUID id, Instant maintenant) {
        var e = inscriptions.pourMiseAJour(id)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.INSCRIPTION_EXPIREE, MESSAGE_EXPIREE));
        if (e.finaliseeLe() != null || !e.codeExpireLe().isAfter(maintenant)) {
            throw new ErreurMetier(CodeErreur.INSCRIPTION_EXPIREE, MESSAGE_EXPIREE);
        }
        return e;
    }

    /** Six chiffres identiques, ou suite croissante ou décroissante (123456, 987654). */
    static boolean tropSimple(String pin) {
        var identiques = pin.chars().distinct().count() == 1;
        var croissant = true;
        var decroissant = true;
        for (var i = 1; i < pin.length(); i++) {
            var ecart = pin.charAt(i) - pin.charAt(i - 1);
            croissant &= ecart == 1;
            decroissant &= ecart == -1;
        }
        return identiques || croissant || decroissant;
    }

    private String nouveauCode() {
        return String.format("%06d", aleatoire.nextInt(1_000_000));
    }

    /** Le code n'est rendu qu'en mode démonstration (I6). */
    private static Inscription reponse(UUID id, String telephone, EnvoiCode.Envoi envoi, String code, Instant expire,
                                       Instant dernierEnvoi, int renvois, Instant maintenant) {
        var renvoi = dernierEnvoi.plus(DELAI_RENVOI);
        return new Inscription(id, telephone, envoi.canal().name(), envoi.destination(),
                Math.max(0, Duration.between(maintenant, expire).toSeconds()),
                Math.max(0, Duration.between(maintenant, renvoi).toSeconds()), renvois,
                envoi.canal() == EnvoiCode.Canal.DEMO ? code : null);
    }

    static String empreinte(UUID id, String code) {
        return ServiceAuthentification.empreinte(id + ":" + code);
    }
}
