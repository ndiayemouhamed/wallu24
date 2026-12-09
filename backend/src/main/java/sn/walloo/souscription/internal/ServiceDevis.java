package sn.walloo.souscription.internal;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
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
import sn.walloo.organisation.api.FraisOperation;
import sn.walloo.organisation.api.Reseaux;
import sn.walloo.pricing.api.Duree;
import sn.walloo.simulation.api.SimulateurAuto;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import sn.walloo.souscription.internal.MessagesSouscription.Devis;
import sn.walloo.souscription.internal.MessagesSouscription.DevisDemande;
import sn.walloo.souscription.internal.MessagesSouscription.FraisOperationDevis;
import sn.walloo.souscription.internal.MessagesSouscription.ReseauVendeur;
import sn.walloo.souscription.internal.MessagesSouscription.StatutDevis;
import sn.walloo.souscription.internal.MessagesSouscription.TypePiece;
import tools.jackson.databind.json.JsonMapper;

/**
 * Devis (L2-T3) : le serveur recalcule l'offre de la compagnie choisie, refuse une offre incomplète
 * (S7) et un véhicule déjà assuré sur la période (P5), ajoute les frais d'opération (P1, P27) et
 * fige le tout 30 minutes (P6).
 */
@Service
class ServiceDevis {

    static final String PROFIL_CLIENT = "CLIENT";
    /** Valeurs par défaut ; réglables dans le back office (paramètres de souscription, BO-T6). */
    static final int VALIDITE_MINUTES = 30;
    static final int CONSERVATION_JOURS = 15;
    /** Pièces exigées par défaut (P12) ; réglables par produit (BO-T6). */
    /**
     * Par défaut, la carte grise seule (recto et verso, lue au début du parcours) : la pièce d'identité est
     * facultative (décision du 05/12/2026). Un produit peut l'exiger dans le back office (BO-T6).
     */
    static final List<TypePiece> PIECES_REQUISES = List.of(TypePiece.CARTE_GRISE_RECTO, TypePiece.CARTE_GRISE_VERSO);

    private final SimulateurAuto simulateur;
    private final FraisOperation fraisOperation;
    private final Reseaux reseaux;
    private final DevisJdbc jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final JsonMapper json;
    private final org.springframework.jdbc.core.simple.JdbcClient jdbcClient;
    private final sn.walloo.common.api.Parametres parametres;
    private final ServiceCodesPromo codesPromo;

    ServiceDevis(SimulateurAuto simulateur, FraisOperation fraisOperation, Reseaux reseaux, DevisJdbc jdbc,
                 UtilisateurCourant utilisateurs, Horloge horloge, JournalAudit journal, JsonMapper json,
                 org.springframework.jdbc.core.simple.JdbcClient jdbcClient, sn.walloo.common.api.Parametres parametres,
                 ServiceCodesPromo codesPromo) {
        this.parametres = parametres;
        this.codesPromo = codesPromo;
        this.simulateur = simulateur;
        this.fraisOperation = fraisOperation;
        this.reseaux = reseaux;
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
        this.journal = journal;
        this.json = json;
        this.jdbcClient = jdbcClient;
    }

    @Transactional
    Devis creer(DevisDemande d) {
        var client = client();
        var maintenant = horloge.maintenant();
        var v = d.vehicule();
        if (v.annee() > horloge.aujourdhui().getYear() + 1) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Année du véhicule invalide.", "vehicule.annee",
                    "au plus " + (horloge.aujourdhui().getYear() + 1));
        }
        var reseau = d.codeVendeur() == null || d.codeVendeur().isBlank() ? null
                : reseaux.actifParCode(d.codeVendeur()).orElseThrow(() -> ErreurMetier.surChamp(CodeErreur.CODE_VENDEUR_INVALIDE,
                        "Ce code vendeur n'existe pas.", "codeVendeur", "code inconnu ou réseau inactif"));

        var offre = simulateur.calculer(new SimulateurAuto.Demande(
                new SimulateurAuto.Vehicule(v.categorie(), v.energie(), v.puissanceFiscaleCv(), v.remorque(), v.nombrePlaces(),
                        v.valeurNeuve(), v.valeurDeclaree(), v.cylindreeCm3(), v.engin()),
                d.garanties(), d.dureeMois(), d.dateDebut(), d.compagnie().strip(), d.dateFin()));
        if (!offre.complete()) {
            var manquantes = offre.lignes().stream().filter(l -> !"ACCORDEE".equals(l.statut()))
                    .map(SimulateurAuto.LigneGarantie::libelle).toList();
            throw ErreurMetier.surChamp(CodeErreur.OFFRE_INCOMPLETE, offre.compagnieNom() + " ne couvre pas : "
                    + String.join(", ", manquantes) + ".", "garanties", "garanties non couvertes : " + String.join(", ", manquantes));
        }

        var dateFin = offre.dateFin();
        var cle = cleImmatriculation(v.immatriculation());
        if (jdbc.vehiculeDejaAssure(cle, d.dateDebut(), dateFin)) {
            throw ErreurMetier.surChamp(CodeErreur.VEHICULE_DEJA_ASSURE,
                    "Ce véhicule est déjà assuré sur cette période.", "vehicule.immatriculation", "déjà couvert entre "
                            + d.dateDebut() + " et " + dateFin);
        }

        var taux = fraisOperation.tauxPour(reseau == null ? null : reseau.operateurId());
        var montantFrais = FraisOperation.montant(offre.totalGaranties(), taux);
        // Code promo du client : réduit seulement les frais d'opération (décision du 02/12/2026).
        var remise = codesPromo.remisePour(client.compteId(), montantFrais).orElse(null);
        var montantRemise = remise == null ? 0 : remise.montant();
        var lignes = offre.lignes().stream().map(l -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("garantie", Map.of("code", l.code(), "libelle", l.libelle()));
            m.put("statut", l.statut());
            m.put("montant", l.montant());
            return m;
        }).toList();
        var ligne = new DevisJdbc.Ligne(UUID.randomUUID(), client.compteId(), offre.compagnieCode(), offre.compagnieNom(),
                json.writeValueAsString(v), cle, json.writeValueAsString(lignes), json.writeValueAsString(offre.frais()),
                offre.dureeMois(), d.dateDebut(), dateFin, offre.totalGaranties(), offre.totalFrais(), offre.total(),
                taux, montantFrais, offre.total() + montantFrais - montantRemise,
                reseau == null ? null : reseau.id(), reseau == null ? null : reseau.code(), reseau == null ? null : reseau.nom(),
                reseau == null ? null : reseau.operateurId(), maintenant.plus(validite()), null, maintenant,
                remise == null ? null : remise.code(), remise == null ? null : remise.pourcentage(), montantRemise);
        jdbc.inserer(ligne);
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.DEVIS_CREE").parActeur(client.compteId(), null)
                .surCible("devis", ligne.id().toString())
                .avecDetails(Map.of("compagnie", offre.compagnieCode(), "totalAPayer", ligne.totalAPayer())));
        return devis(ligne);
    }

    @Transactional(readOnly = true)
    Devis lire(UUID id) {
        return jdbc.duClient(id, client().compteId()).map(this::devis)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Devis introuvable."));
    }

    @Transactional(readOnly = true)
    List<Devis> mesDevis() {
        return jdbc.recentsDuClient(client().compteId(), horloge.maintenant().minus(conservation())).stream().map(this::devis).toList();
    }

    /** « Supprimer ce devis » (Mes simulations) : masqué, sauf s'il est payé. */
    @Transactional
    void masquer(UUID id) {
        var client = client().compteId();
        var d = jdbc.duClient(id, client).orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Devis introuvable."));
        if (d.contratId() != null) {
            throw new ErreurMetier(CodeErreur.PAIEMENT_DEJA_CONFIRME, "Ce devis est payé : il reste dans vos contrats.");
        }
        jdbc.masquer(id, client);
    }

    Utilisateur client() {
        var u = utilisateurs.exiger();
        if (!u.profils().contains(PROFIL_CLIENT)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Seul un compte client peut souscrire.");
        }
        return u;
    }

    Duration validite() {
        return Duration.ofMinutes(parametres.entier(sn.walloo.common.api.Parametres.VALIDITE_DEVIS_MINUTES, VALIDITE_MINUTES));
    }

    Duration conservation() {
        return Duration.ofDays(parametres.entier(sn.walloo.common.api.Parametres.CONSERVATION_DEVIS_JOURS, CONSERVATION_JOURS));
    }

    /** Pièces exigées pour le produit Auto de la compagnie (BO-T6), carte grise par défaut, dans l'ordre de {@link TypePiece}. */
    List<TypePiece> piecesRequises(String compagnie) {
        return piecesRequisesProduit(compagnie + "-AUTO");
    }

    List<TypePiece> piecesRequisesProduit(String produit) {
        return parametres.lire(sn.walloo.common.api.Parametres.PREFIXE_PIECES + produit)
                .map(v -> java.util.Arrays.stream(TypePiece.values()).filter(t -> java.util.Arrays.asList(v.valeur().split(",")).contains(t.name())).toList())
                .orElse(PIECES_REQUISES);
    }

    /** Pièces déjà déposées, dans l'ordre de {@link TypePiece}. */
    List<TypePiece> piecesDeposees(UUID devisId) {
        var types = jdbcClient.sql("SELECT type FROM souscription.piece WHERE devis_id = :d").param("d", devisId)
                .query(String.class).list();
        return java.util.Arrays.stream(TypePiece.values()).filter(t -> types.contains(t.name())).toList();
    }

    /** « dk-1234 ab » → « DK1234AB » : une même plaque écrite de deux façons est reconnue (P5). */
    static String cleImmatriculation(String immatriculation) {
        return immatriculation.toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private Devis devis(DevisJdbc.Ligne l) {
        var statut = l.contratId() != null ? StatutDevis.PAYE
                : l.valideJusquA().isAfter(horloge.maintenant()) ? StatutDevis.VALIDE : StatutDevis.EXPIRE;
        return new Devis(l.id(), statut, new Compagnie(l.compagnieCode(), l.compagnieNom()), json.readTree(l.vehicule()),
                json.readTree(l.lignes()), l.dureeMois(), Duree.entre(l.dateDebut(), l.dateFin()).jours(), l.dateDebut(), l.dateFin(),
                l.primeNette(), json.readTree(l.frais()),
                l.totalFrais(), l.primeTtc(), new FraisOperationDevis(l.tauxFraisOperation(), l.fraisOperation()),
                l.totalAPayer(), l.valideJusquA(), piecesRequises(l.compagnieCode()), piecesDeposees(l.id()),
                l.reseauCode() == null ? null : new ReseauVendeur(l.reseauCode(), l.reseauNom()), l.contratId(), l.creeLe(),
                l.remiseCode() == null ? null : new MessagesSouscription.RemiseDevis(l.remiseCode(), l.remisePourcentage(), l.remiseMontant()));
    }
}
