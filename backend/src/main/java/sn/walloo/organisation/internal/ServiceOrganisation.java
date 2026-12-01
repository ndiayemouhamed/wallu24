package sn.walloo.organisation.internal;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.organisation.internal.MessagesOrganisation.Operateur;
import sn.walloo.organisation.internal.MessagesOrganisation.OperateurSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.Page;
import sn.walloo.organisation.internal.MessagesOrganisation.Reseau;
import sn.walloo.organisation.internal.MessagesOrganisation.ReseauSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.Statut;
import sn.walloo.organisation.internal.OrganisationJdbc.LigneOperateur;
import sn.walloo.organisation.internal.OrganisationJdbc.LigneReseau;
import sn.walloo.organisation.internal.OrganisationJdbc.Table;

/**
 * Opérateurs et réseaux : droits, cloisonnement (R4), unicités, verrou optimiste, audit.
 *
 * <p>Droits :
 * <ul>
 *   <li>lire : {@code ADMIN_PLATEFORME} voit tout ; tout autre compte ne voit que son opérateur
 *       et ses réseaux. Une ressource d'un autre opérateur répond {@code 404}, comme si elle
 *       n'existait pas (api/codes-erreur.md) ;</li>
 *   <li>créer un opérateur : {@code ADMIN_PLATEFORME} seulement ;</li>
 *   <li>modifier son opérateur (et son logo) : permission {@value #PERMISSION_OPERATEURS}
 *       « Gérer les Comptes Opérateurs » ;</li>
 *   <li>créer ou modifier un réseau de son opérateur (et son logo) : permission
 *       {@value #PERMISSION_RESEAUX} « Manager la classification Orga (Réseau) ».</li>
 * </ul>
 */
@Service
class ServiceOrganisation {

    static final String PERMISSION_OPERATEURS = "48gco";
    static final String PERMISSION_RESEAUX = "37mc";

    private final OrganisationJdbc jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final ServicePays pays;

    ServiceOrganisation(OrganisationJdbc jdbc, UtilisateurCourant utilisateurs, Horloge horloge, JournalAudit journal,
                        ServicePays pays) {
        this.pays = pays;
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.journal = journal;
    }

    // ---------- Opérateurs ----------

    @Transactional(readOnly = true)
    Page<Operateur> listerOperateurs(ParametresListe p) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && u.operateurId() == null) {
            return Page.vide(p.page(), p.taille());
        }
        var restriction = u.porteeGlobale() ? null : u.operateurId();
        var total = jdbc.compterOperateurs(p, restriction);
        var contenu = jdbc.operateurs(p, restriction).stream().map(ServiceOrganisation::operateur).toList();
        return new Page<>(p.page(), p.taille(), total, p.totalPages(total), contenu);
    }

    @Transactional(readOnly = true)
    Operateur lireOperateur(UUID id) {
        return operateur(operateurVisible(utilisateurs.exiger(), id));
    }

    @Transactional
    Operateur creerOperateur(OperateurSaisie saisie) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale()) {
            throw refus("Seul un administrateur plateforme peut créer un opérateur.");
        }
        var s = nettoyer(saisie);
        pays.exigerActif(s.pays(), null);
        verifierUnicitesOperateur(s, null);
        var code = codeOperateur(s.pays(), s.nom(), jdbc.prochainNumeroOperateur());
        var id = jdbc.insererOperateur(code, s, horloge.maintenant());
        auditer(u, "ORGANISATION.OPERATEUR_CREE", "operateur", id, Map.of("code", code));
        return operateur(jdbc.operateur(id).orElseThrow());
    }

    @Transactional
    Operateur modifierOperateur(UUID id, OperateurSaisie saisie) {
        var u = utilisateurs.exiger();
        var actuel = operateurVisible(u, id);
        exigerDroit(u, id, PERMISSION_OPERATEURS, "Votre compte ne peut pas modifier cet opérateur.");
        var s = nettoyer(saisie);
        pays.exigerActif(s.pays(), actuel.saisie().pays());
        verifierUnicitesOperateur(s, id);
        if (jdbc.modifierOperateur(id, s, horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        auditer(u, "ORGANISATION.OPERATEUR_MODIFIE", "operateur", id, Map.of("statut", s.statut().name()));
        return operateur(jdbc.operateur(id).orElseThrow());
    }

    /** L'opérateur doit être visible et modifiable par le compte (frais d'opération) ; renvoie l'utilisateur. */
    Utilisateur exigerModificationOperateur(UUID id) {
        var u = utilisateurs.exiger();
        operateurVisible(u, id);
        exigerDroit(u, id, PERMISSION_OPERATEURS, "Votre compte ne peut pas modifier cet opérateur.");
        return u;
    }

    /** Pour les logos : l'opérateur doit être visible et, en écriture, modifiable par le compte. */
    @Transactional(readOnly = true)
    LigneOperateur operateurPourLogo(UUID id, boolean ecriture) {
        var u = utilisateurs.exiger();
        var ligne = operateurVisible(u, id);
        if (ecriture) {
            exigerDroit(u, id, PERMISSION_OPERATEURS, "Votre compte ne peut pas modifier cet opérateur.");
        }
        return ligne;
    }

    // ---------- Réseaux ----------

    @Transactional(readOnly = true)
    Page<Reseau> listerReseaux(ParametresListe p, UUID filtreOperateur) {
        var u = utilisateurs.exiger();
        UUID operateur;
        if (u.porteeGlobale()) {
            operateur = filtreOperateur;
        } else if (u.operateurId() == null) {
            return Page.vide(p.page(), p.taille());
        } else {
            operateur = u.operateurId();   // filtre ignoré hors plateforme (contrat)
        }
        var total = jdbc.compterReseaux(p, operateur);
        var contenu = jdbc.reseaux(p, operateur).stream().map(ServiceOrganisation::reseau).toList();
        return new Page<>(p.page(), p.taille(), total, p.totalPages(total), contenu);
    }

    @Transactional(readOnly = true)
    Reseau lireReseau(UUID id) {
        return reseau(reseauVisible(utilisateurs.exiger(), id));
    }

    @Transactional
    Reseau creerReseau(ReseauSaisie saisie) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !saisie.operateurId().equals(u.operateurId())) {
            throw refus("Un réseau ne peut être créé que pour l'opérateur de votre compte.");
        }
        if (!jdbc.operateurExiste(saisie.operateurId())) {
            throw introuvable("Opérateur introuvable.");
        }
        exigerDroit(u, saisie.operateurId(), PERMISSION_RESEAUX, "Votre compte ne peut pas créer de réseau.");
        var s = nettoyer(saisie);
        pays.exigerActif(s.pays(), null);
        if (jdbc.valeurPrise(Table.RESEAU, "code", s.code(), null)) {
            throw dejaUtilise("code", "Ce code réseau est déjà utilisé.");
        }
        if (jdbc.valeurPrise(Table.RESEAU, "email", s.email(), null)) {
            throw dejaUtilise("email", "Cet email est déjà utilisé par un autre réseau.");
        }
        var id = jdbc.insererReseau(s, horloge.maintenant());
        auditer(u, "ORGANISATION.RESEAU_CREE", "reseau", id, Map.of("code", s.code(), "operateurId", s.operateurId().toString()));
        return reseau(jdbc.reseau(id).orElseThrow());
    }

    @Transactional
    Reseau modifierReseau(UUID id, ReseauSaisie saisie) {
        var u = utilisateurs.exiger();
        var ligne = reseauVisible(u, id);
        exigerDroit(u, ligne.operateurId(), PERMISSION_RESEAUX, "Votre compte ne peut pas modifier ce réseau.");
        var s = nettoyer(saisie);
        pays.exigerActif(s.pays(), ligne.saisie().pays());
        if (jdbc.valeurPrise(Table.RESEAU, "email", s.email(), id)) {
            throw dejaUtilise("email", "Cet email est déjà utilisé par un autre réseau.");
        }
        if (jdbc.modifierReseau(id, s, horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        auditer(u, "ORGANISATION.RESEAU_MODIFIE", "reseau", id, Map.of("statut", s.statut().name()));
        return reseau(jdbc.reseau(id).orElseThrow());
    }

    @Transactional(readOnly = true)
    LigneReseau reseauPourLogo(UUID id, boolean ecriture) {
        var u = utilisateurs.exiger();
        var ligne = reseauVisible(u, id);
        if (ecriture) {
            exigerDroit(u, ligne.operateurId(), PERMISSION_RESEAUX, "Votre compte ne peut pas modifier ce réseau.");
        }
        return ligne;
    }

    void auditerLogo(Table table, UUID id, String action) {
        var u = utilisateurs.exiger();
        var nature = table == Table.OPERATEUR ? "operateur" : "reseau";
        auditer(u, "ORGANISATION.LOGO_" + action, nature, id, Map.of());
    }

    // ---------- Règles ----------

    /**
     * Code opérateur généré (O1) : pays, nom sans accents ni caractères spéciaux (30 caractères
     * au plus), numéro sur 4 chiffres. Ex. « Walloo Sénégal », SN, 1 → SN-WALLOOSENEGAL-0001.
     */
    static String codeOperateur(String pays, String nom, int numero) {
        var sansAccents = Normalizer.normalize(nom, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        var lettres = sansAccents.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        if (lettres.isEmpty()) {
            lettres = "OPERATEUR";
        }
        if (lettres.length() > 30) {
            lettres = lettres.substring(0, 30);
        }
        return pays + "-" + lettres + "-" + String.format(Locale.ROOT, "%04d", numero);
    }

    private LigneOperateur operateurVisible(Utilisateur u, UUID id) {
        return jdbc.operateur(id).filter(o -> u.voitOperateur(o.id()))
                .orElseThrow(() -> introuvable("Opérateur introuvable."));
    }

    private LigneReseau reseauVisible(Utilisateur u, UUID id) {
        return jdbc.reseau(id).filter(r -> u.voitOperateur(r.operateurId()))
                .orElseThrow(() -> introuvable("Réseau introuvable."));
    }

    private static void exigerDroit(Utilisateur u, UUID operateur, String permission, String message) {
        if (u.porteeGlobale()) {
            return;
        }
        if (!operateur.equals(u.operateurId()) || !u.aPermission(permission)) {
            throw refus(message);
        }
    }

    private void verifierUnicitesOperateur(OperateurSaisie s, UUID saufId) {
        if (jdbc.valeurPrise(Table.OPERATEUR, "email", s.email(), saufId)) {
            throw dejaUtilise("email", "Cet email est déjà utilisé par un autre opérateur.");
        }
        if (jdbc.valeurPrise(Table.OPERATEUR, "ninea", s.ninea(), saufId)) {
            throw dejaUtilise("ninea", "Ce NINEA est déjà utilisé par un autre opérateur.");
        }
        if (jdbc.valeurPrise(Table.OPERATEUR, "registre_commerce", s.registreCommerce(), saufId)) {
            throw dejaUtilise("registreCommerce", "Ce registre du commerce est déjà utilisé par un autre opérateur.");
        }
        if (jdbc.valeurPrise(Table.OPERATEUR, "site_web", s.siteWeb(), saufId)) {
            throw dejaUtilise("siteWeb", "Ce site web est déjà utilisé par un autre opérateur.");
        }
    }

    private void auditer(Utilisateur u, String action, String type, UUID id, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(u.compteId(), u.operateurId())
                .surCible(type, id.toString()).avecDetails(details));
    }

    /** Espaces de début et de fin retirés ; champ facultatif vide → null. */
    private static OperateurSaisie nettoyer(OperateurSaisie s) {
        return new OperateurSaisie(t(s.nom()), t(s.adresse()), t(s.ville()), t(s.pays()), t(s.telephone()),
                t(s.email()), t(s.contactNom()), t(s.contactPrenom()), t(s.contactTelephone()), t(s.contactEmail()),
                t(s.ninea()), t(s.registreCommerce()), vide(s.siteWeb()),
                s.statut() == null ? Statut.ACTIF : s.statut(), s.version());
    }

    private static ReseauSaisie nettoyer(ReseauSaisie s) {
        return new ReseauSaisie(s.operateurId(), t(s.code()), t(s.nom()), t(s.adresse()), t(s.ville()), t(s.pays()),
                t(s.telephone()), t(s.email()), vide(s.siteWeb()), vide(s.ninea()), vide(s.registreCommerce()),
                s.tauxRemuneration(), s.statut() == null ? Statut.ACTIF : s.statut(), s.version());
    }

    private static String t(String v) {
        return v == null ? null : v.strip();
    }

    private static String vide(String v) {
        return v == null || v.isBlank() ? null : v.strip();
    }

    static Operateur operateur(LigneOperateur l) {
        var s = l.saisie();
        return new Operateur(l.id(), l.code(), l.statut(), l.logoCle() == null ? null : "/operateurs/" + l.id() + "/logo",
                s.nom(), s.adresse(), s.ville(), s.pays(), s.telephone(), s.email(), s.contactNom(), s.contactPrenom(),
                s.contactTelephone(), s.contactEmail(), s.ninea(), s.registreCommerce(), s.siteWeb(),
                l.version(), l.creeLe(), l.modifieLe());
    }

    static Reseau reseau(LigneReseau l) {
        var s = l.saisie();
        return new Reseau(l.id(), l.operateurId(), l.code(), l.statut(), l.logoCle() == null ? null : "/reseaux/" + l.id() + "/logo",
                s.nom(), s.adresse(), s.ville(), s.pays(), s.telephone(), s.email(), s.siteWeb(), s.ninea(),
                s.registreCommerce(), s.tauxRemuneration(), l.version(), l.creeLe(), l.modifieLe());
    }

    private static ErreurMetier refus(String message) {
        return new ErreurMetier(CodeErreur.ACCES_REFUSE, message);
    }

    private static ErreurMetier introuvable(String message) {
        return new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, message);
    }

    private static ErreurMetier conflitVersion() {
        return new ErreurMetier(CodeErreur.CONFLIT_VERSION,
                "La ressource a été modifiée entre-temps : rechargez-la avant de réessayer.");
    }

    private static ErreurMetier dejaUtilise(String champ, String message) {
        return ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, message, champ, "valeur déjà utilisée");
    }
}
