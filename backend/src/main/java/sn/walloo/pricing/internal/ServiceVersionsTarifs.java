package sn.walloo.pricing.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.Comptes;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.pricing.api.MoteurTarification.Vehicule;
import sn.walloo.pricing.internal.MessagesTarifs.CompagnieTarifs;
import sn.walloo.pricing.internal.MessagesTarifs.Comparaison;
import sn.walloo.pricing.internal.MessagesTarifs.Controle;
import sn.walloo.pricing.internal.MessagesTarifs.Differences;
import sn.walloo.pricing.internal.MessagesTarifs.NouvelleVersion;
import sn.walloo.pricing.internal.MessagesTarifs.Publication;
import sn.walloo.pricing.internal.MessagesTarifs.Version;
import sn.walloo.pricing.internal.MessagesTarifs.VersionModification;
import sn.walloo.pricing.internal.MessagesTarifs.VersionResume;
import sn.walloo.pricing.internal.VersionsTarifsJdbc.Ligne;
import sn.walloo.pricing.internal.VersionsTarifsJdbc.Statut;

/**
 * Tarifs versionnés (BO-T3 à BO-T5) : brouillon, simulation de contrôle, publication, historique.
 *
 * <p>Droits : lecture avec l'une des permissions du catalogue (48ac, 38mca, 38ms) ; écriture et
 * publication avec {@value #PERMISSION_TARIFS}. La personne qui saisit publie elle-même (BO-D3),
 * après une simulation de contrôle sur le contenu exact ; au-delà de {@value #SEUIL_ECART_POURCENT} %
 * d'écart avec la version publiée, elle doit le confirmer (BO-D2). Les devis déjà émis gardent
 * leur prix : ils sont figés.
 */
@Service
class ServiceVersionsTarifs {

    static final String PERMISSION_TARIFS = "38ms";
    static final List<String> PERMISSIONS_LECTURE = List.of("48ac", "38mca", "38ms");
    static final int SEUIL_ECART_POURCENT = 10;
    static final int DETAILS_MAX = 30;

    /** Jeu de véhicules tests de la simulation de contrôle, pour chaque catégorie du barème. */
    record VehiculeTest(String libelle, Energie energie, int cv, long valeurNeuve, long valeurDeclaree) {}

    static final List<VehiculeTest> VEHICULES_TESTS = List.of(
            new VehiculeTest("Citadine essence 5 CV", Energie.ESSENCE, 5, 6_000_000, 4_000_000),
            new VehiculeTest("Hybride 8 CV", Energie.HYBRIDE_ESSENCE, 8, 20_000_000, 16_000_000),
            new VehiculeTest("Berline diesel 11 CV", Energie.DIESEL, 11, 15_000_000, 10_000_000),
            new VehiculeTest("4x4 essence 20 CV", Energie.ESSENCE, 20, 40_000_000, 30_000_000));

    /** Motos tests de la simulation de contrôle (catégorie 5), si la version a un barème moto. */
    record MotoTest(String libelle, Engin engin, int cylindreeCm3, long valeur) {}

    static final List<MotoTest> MOTOS_TESTS = List.of(
            new MotoTest("Scooter 50 cm³", Engin.MOTO, 50, 600_000),
            new MotoTest("Moto 125 cm³", Engin.MOTO, 125, 900_000),
            new MotoTest("Moto 600 cm³", Engin.MOTO, 600, 5_000_000),
            new MotoTest("Triporteur 150 cm³", Engin.TRIPORTEUR, 150, 1_500_000));

    private final VersionsTarifsJdbc jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Comptes comptes;
    private final Horloge horloge;
    private final JournalAudit journal;

    ServiceVersionsTarifs(VersionsTarifsJdbc jdbc, UtilisateurCourant utilisateurs, Comptes comptes, Horloge horloge,
                          JournalAudit journal) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.comptes = comptes;
        this.horloge = horloge;
        this.journal = journal;
    }

    // ---------- Lecture ----------

    @Transactional(readOnly = true)
    List<CompagnieTarifs> compagnies() {
        exigerLecture();
        var resultat = new ArrayList<CompagnieTarifs>();
        for (var c : jdbc.compagniesTarifees()) {
            var versions = jdbc.versions(c);
            var publiee = versions.stream().filter(v -> v.statut() == Statut.PUBLIEE).findFirst();
            var brouillon = versions.stream().filter(v -> v.statut() == Statut.BROUILLON).findFirst();
            resultat.add(new CompagnieTarifs(c, publiee.map(Ligne::numero).orElse(null), publiee.map(Ligne::publieLe).orElse(null),
                    brouillon.map(Ligne::id).orElse(null)));
        }
        return resultat;
    }

    @Transactional(readOnly = true)
    List<VersionResume> versions(String compagnie) {
        exigerLecture();
        return jdbc.versions(compagnie).stream().map(this::resume).toList();
    }

    @Transactional(readOnly = true)
    Version version(UUID id) {
        exigerLecture();
        return vue(jdbc.version(id).orElseThrow(ServiceVersionsTarifs::introuvable));
    }

    // ---------- Brouillon ----------

    @Transactional
    Version creerBrouillon(String compagnie, NouvelleVersion demande) {
        var u = exigerEcriture();
        if (!compagnie.matches("^[A-Z][A-Z0-9]{1,19}$")) {
            throw introuvable();
        }
        if (jdbc.brouillonExiste(compagnie)) {
            throw ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE,
                    "Un brouillon existe déjà pour cette compagnie : terminez-le ou abandonnez-le.", "compagnie", "brouillon en cours");
        }
        ContenuTarif contenu;
        String origine;
        if (demande != null && demande.depuis() != null) {
            var source = jdbc.version(demande.depuis()).filter(v -> v.compagnie().equals(compagnie))
                    .orElseThrow(() -> ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Version d'origine inconnue.",
                            "depuis", "version inconnue pour cette compagnie"));
            contenu = source.contenu();
            origine = "version " + source.numero();
        } else {
            var publiee = jdbc.publiee(compagnie);
            contenu = publiee.map(Ligne::contenu).orElse(new ContenuTarif(List.of(), List.of(), List.of()));
            origine = publiee.map(p -> "version " + p.numero()).orElse("vide");
        }
        var commentaire = demande == null || demande.commentaire() == null || demande.commentaire().isBlank()
                ? null : demande.commentaire().strip();
        var id = jdbc.inserer(compagnie, Statut.BROUILLON, commentaire, contenu, u.compteId(), horloge.maintenant());
        auditer(u, "PRICING.VERSION_CREEE", id, Map.of("compagnie", compagnie, "depuis", origine));
        return vue(jdbc.version(id).orElseThrow());
    }

    @Transactional
    Version modifier(UUID id, VersionModification m) {
        var u = exigerEcriture();
        var v = brouillon(id);
        // Sans barème moto dans la demande (client plus ancien), celui du brouillon est gardé.
        var contenu = new ContenuTarif(m.rc(), m.regles(), m.frais(), m.rcMoto() == null ? v.contenu().rcMoto() : m.rcMoto());
        var erreurs = contenu.erreursDeForme();
        if (!erreurs.isEmpty()) {
            throw new ErreurMetier(CodeErreur.VALIDATION_ECHOUEE,
                    erreurs.size() == 1 ? "1 ligne est invalide." : erreurs.size() + " lignes sont invalides.", erreurs);
        }
        var commentaire = m.commentaire() == null || m.commentaire().isBlank() ? null : m.commentaire().strip();
        if (jdbc.modifier(v.id(), commentaire, contenu, m.version(), horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        auditer(u, "PRICING.VERSION_MODIFIEE", id, Map.of("compagnie", v.compagnie(), "plagesRc", contenu.rc().size(),
                "tranchesMoto", contenu.rcMoto().size(), "regles", contenu.regles().size(), "frais", contenu.frais().size()));
        return vue(jdbc.version(id).orElseThrow());
    }

    @Transactional
    void abandonner(UUID id) {
        var u = exigerEcriture();
        var v = brouillon(id);
        jdbc.supprimerBrouillon(id);
        auditer(u, "PRICING.VERSION_ABANDONNEE", id, Map.of("compagnie", v.compagnie(), "numero", v.numero()));
    }

    // ---------- Contrôle et publication ----------

    @Transactional
    Controle controler(UUID id) {
        var u = exigerEcriture();
        var v = brouillon(id);
        var controle = controle(v.contenu(), jdbc.publiee(v.compagnie()).map(Ligne::contenu).orElse(null));
        jdbc.enregistrerControle(id, controle, empreinte(v.contenu()));
        auditer(u, "PRICING.VERSION_CONTROLEE", id, Map.of("compagnie", v.compagnie(),
                "bloquants", controle.bloquants().size(),
                "ecartMaxPourcent", controle.ecartMaxPourcent() == null ? "-" : controle.ecartMaxPourcent().toPlainString()));
        return controle;
    }

    @Transactional
    Version publier(UUID id, Publication p) {
        var u = exigerEcriture();
        var v = brouillon(id);
        if (v.version() != p.version()) {
            throw conflitVersion();
        }
        var controle = controleAJour(v);
        if (controle == null) {
            throw new ErreurMetier(CodeErreur.CONTROLE_TARIF_REQUIS,
                    "Lancez la simulation de contrôle sur cette version avant de la publier.");
        }
        if (!controle.bloquants().isEmpty()) {
            throw new ErreurMetier(CodeErreur.CONTROLE_TARIF_REQUIS,
                    "La simulation de contrôle a trouvé " + controle.bloquants().size() + " anomalie(s) : corrigez-les avant de publier.");
        }
        if (controle.confirmationRequise() && !p.confirmerEcart()) {
            throw new ErreurMetier(CodeErreur.CONTROLE_TARIF_REQUIS, "L'écart de prime dépasse " + SEUIL_ECART_POURCENT
                    + " % (" + controle.ecartMaxPourcent().toPlainString() + " %) : confirmez la publication.");
        }
        var precedente = jdbc.publiee(v.compagnie());
        var differences = differences(precedente.map(Ligne::contenu).orElse(null), v.contenu());
        if (jdbc.publier(v, differences, u.compteId(), horloge.maintenant()) == 0) {
            throw conflitVersion();
        }
        auditer(u, "PRICING.VERSION_PUBLIEE", id, Map.of("compagnie", v.compagnie(), "numero", v.numero(),
                "remplace", precedente.map(l -> String.valueOf(l.numero())).orElse("-"), "confirmationEcart", p.confirmerEcart()));
        return vue(jdbc.version(id).orElseThrow());
    }

    /** Contrôles bloquants et comparaison des primes du jeu de véhicules tests avec la version publiée. */
    Controle controle(ContenuTarif nouvelle, ContenuTarif actuelle) {
        var bloquants = new ArrayList<>(nouvelle.anomalies(actuelle == null ? Set.of() : actuelle.categories(),
                actuelle == null ? Set.of() : actuelle.engins()));
        var comparaisons = new ArrayList<Comparaison>();
        BigDecimal ecartMax = null;
        if (bloquants.isEmpty() || !nouvelle.rc().isEmpty()) {
            var reglesNouvelles = nouvelle.reglesParCle();
            var reglesActuelles = actuelle == null ? Map.<String, CalculPrime.Regle>of() : actuelle.reglesParCle();
            for (var categorie : nouvelle.categories()) {
                var garanties = new LinkedHashSet<String>();
                reglesNouvelles.values().stream().filter(r -> r.categorie().equals(categorie)).map(CalculPrime.Regle::garantie)
                        .sorted().forEach(garanties::add);
                for (var t : VEHICULES_TESTS) {
                    var vehicule = new Vehicule(categorie, t.energie(), t.cv(), false, t.valeurNeuve(), t.valeurDeclaree());
                    var nouvellePrime = prime(nouvelle, reglesNouvelles, vehicule, garanties);
                    var actuellePrime = actuelle == null ? null : prime(actuelle, reglesActuelles, vehicule, garanties);
                    Long ecart = nouvellePrime == null || actuellePrime == null ? null : nouvellePrime - actuellePrime;
                    BigDecimal pourcent = ecart == null || actuellePrime == 0 ? null
                            : BigDecimal.valueOf(ecart * 100).divide(BigDecimal.valueOf(actuellePrime), 1, RoundingMode.HALF_UP);
                    if (pourcent != null && (ecartMax == null || pourcent.abs().compareTo(ecartMax) > 0)) {
                        ecartMax = pourcent.abs();
                    }
                    comparaisons.add(new Comparaison(categorie, t.libelle(), actuellePrime, nouvellePrime, ecart, pourcent));
                }
            }
            if (!nouvelle.rcMoto().isEmpty()) {
                var categorie = MoteurTarification.CATEGORIE_MOTO;
                var garanties = new LinkedHashSet<String>();
                reglesNouvelles.values().stream().filter(r -> r.categorie().equals(categorie)).map(CalculPrime.Regle::garantie)
                        .sorted().forEach(garanties::add);
                for (var t : MOTOS_TESTS) {
                    var moto = new Vehicule(categorie, Energie.ESSENCE, 1, false, t.valeur(), t.valeur(), t.engin(), t.cylindreeCm3());
                    var nouvellePrime = prime(nouvelle, reglesNouvelles, moto, garanties);
                    var actuellePrime = actuelle == null ? null : prime(actuelle, reglesActuelles, moto, garanties);
                    Long ecart = nouvellePrime == null || actuellePrime == null ? null : nouvellePrime - actuellePrime;
                    BigDecimal pourcent = ecart == null || actuellePrime == 0 ? null
                            : BigDecimal.valueOf(ecart * 100).divide(BigDecimal.valueOf(actuellePrime), 1, RoundingMode.HALF_UP);
                    if (pourcent != null && (ecartMax == null || pourcent.abs().compareTo(ecartMax) > 0)) {
                        ecartMax = pourcent.abs();
                    }
                    comparaisons.add(new Comparaison(categorie, t.libelle(), actuellePrime, nouvellePrime, ecart, pourcent));
                }
            }
        }
        var confirmation = ecartMax != null && ecartMax.compareTo(BigDecimal.valueOf(SEUIL_ECART_POURCENT)) > 0;
        return new Controle(horloge.maintenant(), List.copyOf(bloquants), List.copyOf(comparaisons), ecartMax, confirmation);
    }

    /** Prime annuelle totale (RC, garanties à règle, taxes et frais), ou {@code null} sans prime RC. */
    static Long prime(ContenuTarif c, Map<String, CalculPrime.Regle> regles, Vehicule v, Set<String> garanties) {
        var rc = MoteurTarification.CATEGORIE_MOTO.equals(v.categorie()) && v.cylindreeCm3() != null
                ? c.primeRcMoto(v.engin() == null ? Engin.MOTO : v.engin(), v.cylindreeCm3())
                : c.primeRc(v.categorie(), v.energie(), v.puissanceCv(), v.remorque());
        if (rc == null) {
            return null;
        }
        long total = rc;
        for (var g : garanties) {
            var regle = regles.get(v.categorie() + "/" + g);
            if (regle != null) {
                total += CalculPrime.primeAnnuelle(regle, v).map(a -> CalculPrime.prorata(a, 12)).orElse(0L);
            }
        }
        var frais = CalculPrime.frais(c.parametresFrais(), rc, total);
        return total + frais.stream().mapToLong(sn.walloo.pricing.api.MoteurTarification.Frais::montant).sum();
    }

    /** Résumé des changements par rapport à la version publiée précédente (historique). */
    static Differences differences(ContenuTarif avant, ContenuTarif apres) {
        if (avant == null) {
            return new Differences(apres.rc().size() + apres.rcMoto().size(), apres.regles().size(), apres.frais().size(),
                    List.of("Première version publiée."));
        }
        var details = new ArrayList<String>();
        var rcAvant = new HashSet<>(avant.rc());
        var rcApres = new HashSet<>(apres.rc());
        int rc = 0;
        for (var p : apres.rc()) {
            if (!rcAvant.contains(p)) {
                rc++;
                details.add("RC " + p.categorie() + " " + p.energie() + (p.remorque() ? " remorque" : "") + " " + p.de() + "–" + p.a()
                        + " CV : " + p.montant() + " FCFA");
            }
        }
        for (var p : avant.rc()) {
            if (!rcApres.contains(p)) {
                rc++;
            }
        }
        // Barème moto : compté avec la RC.
        var motoAvant = new HashSet<>(avant.rcMoto());
        var motoApres = new HashSet<>(apres.rcMoto());
        for (var m : apres.rcMoto()) {
            if (!motoAvant.contains(m)) {
                rc++;
                details.add("RC moto " + m.engin() + " " + m.de() + "–" + (m.a() == null ? "" : m.a()) + " cm³ : " + m.montant() + " FCFA");
            }
        }
        rc += (int) avant.rcMoto().stream().filter(m -> !motoApres.contains(m)).count();
        var reglesAvant = new HashSet<>(avant.regles().stream().map(Object::toString).toList());
        var reglesApres = new HashSet<>(apres.regles().stream().map(Object::toString).toList());
        int regles = 0;
        for (var r : apres.regles()) {
            if (!reglesAvant.contains(r.toString())) {
                regles++;
                details.add("Règle " + texte(r, "categorie") + " " + texte(r, "garantie") + " modifiée");
            }
        }
        regles += (int) avant.regles().stream().filter(r -> !reglesApres.contains(r.toString())
                && apres.regles().stream().noneMatch(n -> Objects.equals(texte(n, "categorie"), texte(r, "categorie"))
                && Objects.equals(texte(n, "garantie"), texte(r, "garantie")))).count();
        var fraisAvant = new HashSet<>(avant.frais());
        int frais = 0;
        for (var f : apres.frais()) {
            if (!fraisAvant.contains(f)) {
                frais++;
                details.add("Frais " + f.libelle() + " modifié");
            }
        }
        frais += (int) avant.frais().stream().filter(f -> apres.frais().stream().noneMatch(n -> n.code().equals(f.code()))).count();
        return new Differences(rc, regles, frais, details.size() > DETAILS_MAX ? List.copyOf(details.subList(0, DETAILS_MAX)) : List.copyOf(details));
    }

    private static String texte(tools.jackson.databind.JsonNode n, String champ) {
        var v = n.get(champ);
        return v == null ? null : v.asString();
    }

    // ---------- Outils ----------

    private Controle controleAJour(Ligne v) {
        if (v.controle() == null || !empreinte(v.contenu()).equals(v.controleEmpreinte())) {
            return null;
        }
        return jdbc.lire(v.controle(), Controle.class);
    }

    String empreinte(ContenuTarif c) {
        try {
            var texte = jdbc.ecrire(c.rc()) + jdbc.ecrire(c.regles()) + jdbc.ecrire(c.frais())
                    + (c.rcMoto().isEmpty() ? "" : jdbc.ecrire(c.rcMoto()));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(texte.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private Ligne brouillon(UUID id) {
        var v = jdbc.version(id).orElseThrow(ServiceVersionsTarifs::introuvable);
        if (v.statut() != Statut.BROUILLON) {
            throw new ErreurMetier(CodeErreur.CONFLIT_VERSION, "Seul un brouillon peut être modifié, contrôlé ou publié.");
        }
        return v;
    }

    private VersionResume resume(Ligne l) {
        return new VersionResume(l.id(), l.compagnie(), l.numero(), l.statut().name(), l.commentaire(),
                comptes.nom(l.creePar()).orElse(null), l.creeLe(), comptes.nom(l.publiePar()).orElse(null), l.publieLe(),
                l.differences() == null ? null : jdbc.lire(l.differences(), Differences.class));
    }

    private Version vue(Ligne l) {
        var r = resume(l);
        return new Version(r.id(), r.compagnie(), r.numero(), r.statut(), r.commentaire(), r.creePar(), r.creeLe(),
                r.publiePar(), r.publieLe(), r.differences(), l.contenu().rc(), l.contenu().regles(), l.contenu().frais(),
                l.contenu().rcMoto(), l.statut() == Statut.BROUILLON ? controleAJour(l) : null, l.version());
    }

    private Utilisateur exigerLecture() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && PERMISSIONS_LECTURE.stream().noneMatch(u::aPermission)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte n'a pas accès aux tarifs.");
        }
        return u;
    }

    private Utilisateur exigerEcriture() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION_TARIFS)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas modifier les tarifs.");
        }
        return u;
    }

    private void auditer(Utilisateur u, String action, UUID id, Map<String, Object> details) {
        journal.enregistrer(EvenementAudit.succes(action).parActeur(u.compteId(), u.operateurId())
                .surCible("version_tarif", id.toString()).avecDetails(details));
    }

    private static ErreurMetier introuvable() {
        return new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Version de tarif introuvable.");
    }

    private static ErreurMetier conflitVersion() {
        return new ErreurMetier(CodeErreur.CONFLIT_VERSION,
                "La version a été modifiée entre-temps : rechargez-la avant de réessayer.");
    }
}
