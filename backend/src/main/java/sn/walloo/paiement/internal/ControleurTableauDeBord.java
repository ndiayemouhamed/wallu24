package sn.walloo.paiement.internal;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.souscription.api.Souscriptions;

/**
 * Tableau de bord du back office (BO-T12) : ventes de la période, ventes du jour, contrats actifs,
 * paiements du jour par statut et par moyen. Permission {@value #PERMISSION} « Analyse et
 * reporting » ; un opérateur ne voit que ses ventes, la plateforme toutes.
 */
@RestController
class ControleurTableauDeBord {

    static final String PERMISSION = "44ar";
    static final int JOURS_MAX = 366;

    record Total(long nombre, long montant) {}

    record PaiementsMoyen(String moyen, long nombre, long montant) {}

    record PaiementsJour(long total, long confirmes, long enAttente, long echoues, long rembourses, long montantConfirme,
                         List<PaiementsMoyen> parMoyen) {}

    record TableauDeBord(LocalDate du, LocalDate au, Total ventes, Total ventesDuJour, long contratsActifs,
                         PaiementsJour paiementsDuJour, List<Souscriptions.VentesCompagnie> parCompagnie,
                         List<Souscriptions.VentesJour> parJour) {}

    private final Souscriptions souscriptions;
    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;

    ControleurTableauDeBord(Souscriptions souscriptions, JdbcClient jdbc, UtilisateurCourant utilisateurs, Horloge horloge) {
        this.souscriptions = souscriptions;
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
    }

    @GetMapping("/tableau-de-bord")
    @Transactional(readOnly = true)
    TableauDeBord tableau(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate du,
                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate au) {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && (!u.aPermission(PERMISSION) || u.operateurId() == null)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte n'a pas accès au tableau de bord.");
        }
        var aujourdhui = horloge.aujourdhui();
        var fin = au == null ? aujourdhui : au;
        var debut = du == null ? fin.minusDays(29) : du;
        if (fin.isBefore(debut) || ChronoUnit.DAYS.between(debut, fin) >= JOURS_MAX) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Période invalide.", "du", "période d'un jour à un an");
        }
        var operateur = u.porteeGlobale() ? null : u.operateurId();
        var periode = souscriptions.ventes(debut, fin, operateur);
        var jour = souscriptions.ventes(aujourdhui, aujourdhui, operateur);
        return new TableauDeBord(debut, fin, new Total(periode.nombre(), periode.montant()), new Total(jour.nombre(), jour.montant()),
                periode.contratsActifs(), paiementsDuJour(aujourdhui, operateur), periode.parCompagnie(), periode.parJour());
    }

    /** Paiements lancés aujourd'hui (fuseau de référence). Portée : opérateur du devis (lecture de souscription.devis). */
    private PaiementsJour paiementsDuJour(LocalDate jour, UUID operateur) {
        var params = new HashMap<String, Object>();
        params.put("du", jour.atStartOfDay(horloge.fuseau()).toOffsetDateTime());
        params.put("au", jour.plusDays(1).atStartOfDay(horloge.fuseau()).toOffsetDateTime());
        var portee = "";
        if (operateur != null) {
            portee = " AND EXISTS (SELECT 1 FROM souscription.devis d WHERE d.id = p.devis_id AND d.operateur_id = :operateur)";
            params.put("operateur", operateur);
        }
        var de = " FROM paiement.paiement p WHERE p.cree_le >= :du AND p.cree_le < :au" + portee;
        var c = jdbc.sql("""
                SELECT count(*), count(*) FILTER (WHERE p.statut = 'CONFIRME'), count(*) FILTER (WHERE p.statut = 'EN_ATTENTE_CONFIRMATION'),
                       count(*) FILTER (WHERE p.statut = 'ECHOUE'), count(*) FILTER (WHERE p.statut = 'REMBOURSE'),
                       coalesce(sum(p.montant) FILTER (WHERE p.statut = 'CONFIRME'), 0)""" + de).params(params)
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6)}).single();
        var parMoyen = jdbc.sql("SELECT p.moyen, count(*), coalesce(sum(p.montant) FILTER (WHERE p.statut = 'CONFIRME'), 0)" + de
                + " GROUP BY p.moyen ORDER BY 2 DESC").params(params)
                .query((rs, n) -> new PaiementsMoyen(rs.getString(1), rs.getLong(2), rs.getLong(3))).list();
        return new PaiementsJour(c[0], c[1], c[2], c[3], c[4], c[5], parMoyen);
    }
}
