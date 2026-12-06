package sn.walloo.catalogue.internal;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.catalogue.internal.AdministrationCatalogueJdbc.Logo;
import sn.walloo.catalogue.internal.MessagesCatalogue.BrancheAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.CategorieProduit;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieCreation;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.GarantieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.GarantieProduit;
import sn.walloo.catalogue.internal.MessagesCatalogue.LibellesModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.Produit;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitCreation;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitResume;
import sn.walloo.catalogue.internal.MessagesCatalogue.SousBrancheModification;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.StockageObjets;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.pricing.api.BaremesRc;

/**
 * Catalogue administré depuis le back office (BO-T2) : compagnies, catalogue générique, produits
 * (offre d'une compagnie sur une branche), catégories proposées et garanties accordées.
 *
 * <p>Droits (docs/rbac) :
 * <ul>
 *   <li>lire : l'une des permissions ci-dessous ;</li>
 *   <li>compagnies et logos : {@value #PERMISSION_COMPAGNIES} « Administrer les comptes sociétés CA » ;</li>
 *   <li>branches, sous-branches, garanties génériques : {@value #PERMISSION_GENERIQUE} ;</li>
 *   <li>produits : {@value #PERMISSION_PRODUITS} « Manager les catalogues produit spécifiques par CA ».</li>
 * </ul>
 * Le catalogue est commun à la plateforme : il n'est pas cloisonné par opérateur (C11, 1er temps).
 * Toute écriture est journalisée.
 */
@Service
class ServiceAdministrationCatalogue {

    static final String PERMISSION_COMPAGNIES = "48ac";
    static final String PERMISSION_GENERIQUE = "38mca";
    static final String PERMISSION_PRODUITS = "38ms";
    static final String BRANCHE_AUTO = "AUTO";
    static final String GARANTIE_RC = "RC";

    static final int TAILLE_MAX_LOGO = 1024 * 1024;
    static final String PNG = "image/png";
    static final String JPEG = "image/jpeg";
    private static final byte[] SIGNATURE_PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    private static final byte[] SIGNATURE_JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};

    private final AdministrationCatalogueJdbc jdbc;
    private final UtilisateurCourant utilisateurs;
    private final BaremesRc baremes;
    private final StockageObjets stockage;
    private final Horloge horloge;
    private final JournalAudit journal;

    ServiceAdministrationCatalogue(AdministrationCatalogueJdbc jdbc, UtilisateurCourant utilisateurs, BaremesRc baremes,
                                   StockageObjets stockage, Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.baremes = baremes;
        this.stockage = stockage;
        this.horloge = horloge;
        this.journal = journal;
    }

    // ---------- Compagnies ----------

    @Transactional(readOnly = true)
    List<CompagnieAdmin> compagnies() {
        exigerLecture();
        return jdbc.compagnies();
    }

    @Transactional(readOnly = true)
    CompagnieAdmin compagnie(String code) {
        exigerLecture();
        return jdbc.compagnie(code).orElseThrow(() -> introuvable("Compagnie introuvable."));
    }

    @Transactional
    CompagnieAdmin creerCompagnie(CompagnieCreation saisie) {
        var u = exiger(PERMISSION_COMPAGNIES, "Votre compte ne peut pas créer de compagnie.");
        var s = new CompagnieCreation(t(saisie.code()), t(saisie.nom()), vide(saisie.adresse()), vide(saisie.contactNom()),
                vide(saisie.telephone()), vide(saisie.email()), vide(saisie.registreCommerce()));
        if (jdbc.compagnieExiste(s.code())) {
            throw dejaUtilise("code", "Ce code de compagnie est déjà utilisé.");
        }
        if (jdbc.nomCompagniePris(s.nom(), null)) {
            throw dejaUtilise("nom", "Une compagnie porte déjà ce nom.");
        }
        jdbc.insererCompagnie(s, horloge.maintenant());
        auditer(u, "CATALOGUE.COMPAGNIE_CREEE", "compagnie", s.code(), Map.of("nom", s.nom()));
        return jdbc.compagnie(s.code()).orElseThrow();
    }

    @Transactional
    CompagnieAdmin modifierCompagnie(String code, CompagnieModification saisie) {
        var u = exiger(PERMISSION_COMPAGNIES, "Votre compte ne peut pas modifier de compagnie.");
        if (!jdbc.compagnieExiste(code)) {
            throw introuvable("Compagnie introuvable.");
        }
        var s = new CompagnieModification(t(saisie.nom()), vide(saisie.adresse()), vide(saisie.contactNom()),
                vide(saisie.telephone()), vide(saisie.email()), vide(saisie.registreCommerce()), saisie.actif(), saisie.version());
        if (jdbc.nomCompagniePris(s.nom(), code)) {
            throw dejaUtilise("nom", "Une compagnie porte déjà ce nom.");
        }
        if (jdbc.modifierCompagnie(code, s, horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        auditer(u, "CATALOGUE.COMPAGNIE_MODIFIEE", "compagnie", code, Map.of("actif", s.actif()));
        return jdbc.compagnie(code).orElseThrow();
    }

    record Image(byte[] contenu, String type) {}

    @Transactional(readOnly = true)
    Optional<Image> lireLogo(String code) {
        exigerLecture();
        if (!jdbc.compagnieExiste(code)) {
            throw introuvable("Compagnie introuvable.");
        }
        return jdbc.logo(code).flatMap(l -> stockage.lire(l.cle()).map(o -> new Image(o.contenu(), l.type())));
    }

    @Transactional
    void deposerLogo(String code, byte[] contenu, String typeAnnonce) {
        var u = exiger(PERMISSION_COMPAGNIES, "Votre compte ne peut pas modifier de compagnie.");
        if (!jdbc.compagnieExiste(code)) {
            throw introuvable("Compagnie introuvable.");
        }
        var image = validerLogo(contenu, typeAnnonce);
        var cle = "logos/compagnies/" + code + "/" + UUID.randomUUID();
        stockage.deposer(cle, image.contenu(), image.type());
        jdbc.remplacerLogo(code, new Logo(cle, image.type()), horloge.maintenant()).ifPresent(l -> stockage.supprimer(l.cle()));
        auditer(u, "CATALOGUE.LOGO_DEPOSE", "compagnie", code, Map.of());
    }

    @Transactional
    void supprimerLogo(String code) {
        var u = exiger(PERMISSION_COMPAGNIES, "Votre compte ne peut pas modifier de compagnie.");
        if (!jdbc.compagnieExiste(code)) {
            throw introuvable("Compagnie introuvable.");
        }
        jdbc.remplacerLogo(code, null, horloge.maintenant()).ifPresent(l -> {
            stockage.supprimer(l.cle());
            auditer(u, "CATALOGUE.LOGO_SUPPRIME", "compagnie", code, Map.of());
        });
    }

    static Image validerLogo(byte[] contenu, String typeAnnonce) {
        if (contenu.length > TAILLE_MAX_LOGO) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Le logo ne doit pas dépasser 1 Mo.");
        }
        var type = typeAnnonce == null ? "" : typeAnnonce.split(";")[0].strip().toLowerCase(Locale.ROOT);
        if (PNG.equals(type) && commencePar(contenu, SIGNATURE_PNG)) {
            return new Image(contenu, PNG);
        }
        if (JPEG.equals(type) && commencePar(contenu, SIGNATURE_JPEG)) {
            return new Image(contenu, JPEG);
        }
        throw new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE,
                "Le logo doit être une image PNG ou JPEG valide, conforme au type annoncé.");
    }

    private static boolean commencePar(byte[] contenu, byte[] signature) {
        return contenu.length >= signature.length && Arrays.equals(contenu, 0, signature.length, signature, 0, signature.length);
    }

    // ---------- Catalogue générique ----------

    @Transactional(readOnly = true)
    List<BrancheAdmin> branches() {
        exigerLecture();
        return jdbc.branches().stream().map(b -> new BrancheAdmin(b.id(), b.code(), b.type(), b.libelle(), b.description(),
                b.slogan(), b.actif(), b.version(), jdbc.sousBranches(b.id()), jdbc.garanties(b.id()))).toList();
    }

    @Transactional
    BrancheAdmin modifierBranche(int id, LibellesModification saisie) {
        var u = exiger(PERMISSION_GENERIQUE, "Votre compte ne peut pas modifier le catalogue générique.");
        if (jdbc.branche(id).isEmpty()) {
            throw introuvable("Branche introuvable.");
        }
        if (jdbc.modifierBranche(id, libelles(saisie)) == 0) {
            throw conflitVersion();
        }
        auditer(u, "CATALOGUE.BRANCHE_MODIFIEE", "branche", String.valueOf(id), Map.of("actif", saisie.actif()));
        return branches().stream().filter(b -> b.id() == id).findFirst().orElseThrow();
    }

    @Transactional
    void modifierSousBranche(int id, SousBrancheModification saisie) {
        var u = exiger(PERMISSION_GENERIQUE, "Votre compte ne peut pas modifier le catalogue générique.");
        if (!jdbc.sousBrancheExiste(id)) {
            throw introuvable("Sous-branche introuvable.");
        }
        var s = new SousBrancheModification(t(saisie.libelle()), vide(saisie.description()), vide(saisie.slogan()),
                vide(saisie.titreApplication()), vide(saisie.sousTitreApplication()), saisie.actif(), saisie.version());
        if (jdbc.modifierSousBranche(id, s) == 0) {
            throw conflitVersion();
        }
        auditer(u, "CATALOGUE.SOUS_BRANCHE_MODIFIEE", "sous-branche", String.valueOf(id), Map.of("actif", saisie.actif()));
    }

    @Transactional
    void modifierGarantie(String code, GarantieModification saisie) {
        var u = exiger(PERMISSION_GENERIQUE, "Votre compte ne peut pas modifier le catalogue générique.");
        var obligatoire = jdbc.garantieObligatoire(code).orElseThrow(() -> introuvable("Garantie introuvable."));
        if (obligatoire && !saisie.actif()) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Une garantie obligatoire ne peut pas être désactivée.",
                    "actif", "la responsabilité civile reste active");
        }
        var s = new GarantieModification(t(saisie.libelle()), vide(saisie.description()), saisie.actif(), saisie.version());
        if (jdbc.modifierGarantie(code, s) == 0) {
            throw conflitVersion();
        }
        auditer(u, "CATALOGUE.GARANTIE_MODIFIEE", "garantie", code, Map.of("actif", s.actif()));
    }

    // ---------- Produits ----------

    @Transactional(readOnly = true)
    List<ProduitResume> produits() {
        exigerLecture();
        return jdbc.produits();
    }

    @Transactional(readOnly = true)
    Produit produit(String code) {
        exigerLecture();
        return vue(jdbc.produit(code).orElseThrow(() -> introuvable("Produit introuvable.")));
    }

    @Transactional
    Produit creerProduit(ProduitCreation saisie) {
        var u = exiger(PERMISSION_PRODUITS, "Votre compte ne peut pas créer de produit.");
        var compagnie = t(saisie.compagnie());
        if (!jdbc.compagnieExiste(compagnie)) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Compagnie inconnue.", "compagnie", "compagnie inconnue");
        }
        var branche = jdbc.branche(saisie.brancheId()).orElseThrow(() ->
                ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Branche inconnue.", "brancheId", "branche inconnue"));
        if (jdbc.produitExiste(compagnie, branche.id())) {
            throw dejaUtilise("brancheId", "Cette compagnie a déjà un produit sur cette branche.");
        }
        var code = compagnie + "-" + branche.type();
        if (jdbc.codeProduitPris(code)) {
            throw dejaUtilise("brancheId", "Le code produit " + code + " est déjà utilisé.");
        }
        jdbc.insererProduit(code, compagnie, branche.id(), horloge.maintenant());
        auditer(u, "CATALOGUE.PRODUIT_CREE", "produit", code, Map.of("compagnie", compagnie, "branche", branche.type()));
        return vue(jdbc.produit(code).orElseThrow());
    }

    @Transactional
    Produit modifierProduit(String code, ProduitModification saisie) {
        var u = exiger(PERMISSION_PRODUITS, "Votre compte ne peut pas modifier de produit.");
        var p = jdbc.produit(code).orElseThrow(() -> introuvable("Produit introuvable."));
        var categoriesBranche = jdbc.sousBranches(p.brancheId()).stream().map(MessagesCatalogue.SousBrancheAdmin::categorie).toList();
        var garantiesBranche = jdbc.garanties(p.brancheId()).stream().map(MessagesCatalogue.GarantieAdmin::code).toList();
        var categories = new LinkedHashSet<>(saisie.categories().stream().map(String::strip).toList());
        var garanties = new LinkedHashSet<>(saisie.garanties().stream().map(String::strip).toList());

        var erreurs = new ArrayList<ErreurChamp>();
        categories.stream().filter(c -> !categoriesBranche.contains(c))
                .forEach(c -> erreurs.add(new ErreurChamp("categories", "catégorie inconnue dans cette branche : " + c)));
        garanties.stream().filter(g -> !garantiesBranche.contains(g))
                .forEach(g -> erreurs.add(new ErreurChamp("garanties", "garantie inconnue dans cette branche : " + g)));
        if (!erreurs.isEmpty()) {
            throw new ErreurMetier(CodeErreur.VALIDATION_ECHOUEE, "Certaines valeurs sont inconnues.", erreurs);
        }
        if (saisie.actif()) {
            var manques = manquesPourActiver(p, categories, garanties);
            if (!manques.isEmpty()) {
                throw new ErreurMetier(CodeErreur.PRODUIT_INCOMPLET,
                        "Le produit ne peut pas être activé : " + manques.size() + " point(s) à compléter.", manques);
            }
        }
        if (jdbc.modifierProduit(code, vide(saisie.libelle()), vide(saisie.description()), vide(saisie.slogan()),
                saisie.actif(), saisie.version(), horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        jdbc.remplacerCategories(p.compagnie(), p.brancheId(), categories);
        jdbc.remplacerGaranties(p.compagnie(), p.brancheId(), garanties);
        auditer(u, "CATALOGUE.PRODUIT_MODIFIE", "produit", code, Map.of("actif", saisie.actif(),
                "categories", String.join(",", categories), "garanties", String.join(",", garanties)));
        return vue(jdbc.produit(code).orElseThrow());
    }

    /**
     * Conditions d'activation : au moins une catégorie, chaque garantie obligatoire accordée et, en
     * Auto, un barème RC de la compagnie pour chaque catégorie proposée.
     */
    private List<ErreurChamp> manquesPourActiver(AdministrationCatalogueJdbc.LigneProduit p,
                                                 java.util.Set<String> categories, java.util.Set<String> garanties) {
        var manques = new ArrayList<ErreurChamp>();
        if (categories.isEmpty()) {
            manques.add(new ErreurChamp("categories", "au moins une catégorie doit être proposée"));
        }
        jdbc.garanties(p.brancheId()).stream().filter(MessagesCatalogue.GarantieAdmin::obligatoire)
                .filter(g -> !garanties.contains(g.code()))
                .forEach(g -> manques.add(new ErreurChamp("garanties", "garantie obligatoire non accordée : " + g.code())));
        if (BRANCHE_AUTO.equals(p.brancheType())) {
            categories.stream().filter(c -> !baremes.compagnieCouvre(p.compagnie(), c))
                    .forEach(c -> manques.add(new ErreurChamp("categories", "aucun barème RC pour la catégorie " + c)));
        }
        return manques;
    }

    private Produit vue(AdministrationCatalogueJdbc.LigneProduit p) {
        var proposees = jdbc.categoriesProposees(p.compagnie(), p.brancheId());
        var accordees = jdbc.garantiesAccordees(p.compagnie(), p.brancheId());
        var auto = BRANCHE_AUTO.equals(p.brancheType());
        var categories = jdbc.sousBranches(p.brancheId()).stream().map(s -> new CategorieProduit(s.categorie(), s.libelle(),
                proposees.contains(s.categorie()), auto && baremes.compagnieCouvre(p.compagnie(), s.categorie()))).toList();
        var garanties = jdbc.garanties(p.brancheId()).stream()
                .map(g -> new GarantieProduit(g.code(), g.libelle(), g.obligatoire(), accordees.contains(g.code()))).toList();
        return new Produit(p.code(), p.compagnie(), p.compagnieNom(), p.brancheId(), p.brancheType(), p.brancheLibelle(),
                p.libelle(), p.description(), p.slogan(), p.actif(), p.version(), categories, garanties);
    }

    // ---------- Droits et outils ----------

    private Utilisateur exigerLecture() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION_COMPAGNIES) && !u.aPermission(PERMISSION_GENERIQUE)
                && !u.aPermission(PERMISSION_PRODUITS)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte n'a pas accès au catalogue.");
        }
        return u;
    }

    private Utilisateur exiger(String permission, String message) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(permission)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, message);
        }
        return u;
    }

    private void auditer(Utilisateur u, String action, String type, String id, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(u.compteId(), u.operateurId())
                .surCible(type, id).avecDetails(details));
    }

    private static LibellesModification libelles(LibellesModification s) {
        return new LibellesModification(t(s.libelle()), vide(s.description()), vide(s.slogan()), s.actif(), s.version());
    }

    private static String t(String v) {
        return v == null ? null : v.strip();
    }

    private static String vide(String v) {
        return v == null || v.isBlank() ? null : v.strip();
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
