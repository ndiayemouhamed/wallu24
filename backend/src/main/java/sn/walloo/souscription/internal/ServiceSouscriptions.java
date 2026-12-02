package sn.walloo.souscription.internal;

import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurChamp;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.souscription.api.Souscriptions;
import sn.walloo.souscription.internal.MessagesSouscription.TypePiece;

/** {@link Souscriptions} : contrôles avant paiement, création et activation du contrat (L2-T4, L2-T6). */
@Service
class ServiceSouscriptions implements Souscriptions {

    private final DevisJdbc devis;
    private final ServiceDevis serviceDevis;
    private final JdbcClient jdbc;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final ServiceObjets objets;
    private final ServiceContrats contrats;
    private final ServiceCodesPromo codesPromo;

    ServiceSouscriptions(DevisJdbc devis, ServiceDevis serviceDevis, JdbcClient jdbc, Horloge horloge, JournalAudit journal,
                         ServiceObjets objets, ServiceContrats contrats, ServiceCodesPromo codesPromo) {
        this.contrats = contrats;
        this.codesPromo = codesPromo;
        this.devis = devis;
        this.serviceDevis = serviceDevis;
        this.jdbc = jdbc;
        this.horloge = horloge;
        this.journal = journal;
        this.objets = objets;
    }

    @Override
    @Transactional
    public AvantPaiement preparerPaiement(UUID devisId, UUID clientId) {
        var d = devis.duClient(devisId, clientId)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Devis introuvable."));
        if (d.contratId() != null) {
            throw new ErreurMetier(CodeErreur.PAIEMENT_DEJA_CONFIRME, "Ce devis est déjà payé.");
        }
        if (!d.valideJusquA().isAfter(horloge.maintenant())) {
            throw new ErreurMetier(CodeErreur.DEVIS_EXPIRE, "Ce devis a expiré : refaites le calcul du prix.");
        }
        var deposees = serviceDevis.piecesDeposees(devisId);
        var requises = serviceDevis.piecesRequises(d.compagnieCode());
        var manquantes = Arrays.stream(TypePiece.values()).filter(t -> requises.contains(t) && !deposees.contains(t)).toList();
        if (!manquantes.isEmpty()) {
            throw new ErreurMetier(CodeErreur.PIECE_MANQUANTE, manquantes.size() == 1 ? "Il manque 1 pièce." : "Il manque " + manquantes.size() + " pièces.",
                    manquantes.stream().map(t -> new ErreurChamp("pieces." + t.name(), "à déposer")).toList());
        }
        if (devis.vehiculeDejaAssure(d.immatriculationCle(), d.dateDebut(), d.dateFin())) {
            throw ErreurMetier.surChamp(CodeErreur.VEHICULE_DEJA_ASSURE, "Ce véhicule est déjà assuré sur cette période.",
                    "vehicule.immatriculation", "déjà couvert");
        }
        if (jdbc.sql("SELECT count(*) FROM souscription.contrat WHERE devis_id = :d AND statut = 'ANNULE'").param("d", devisId)
                .query(Long.class).single() > 0) {
            throw new ErreurMetier(CodeErreur.DEVIS_EXPIRE, "Ce devis a été annulé : refaites le calcul du prix.");
        }
        var contrat = jdbc.sql("SELECT id FROM souscription.contrat WHERE devis_id = :d").param("d", devisId)
                .query(UUID.class).optional().orElseGet(() -> creerContrat(d));
        return new AvantPaiement(devisId, contrat, d.totalAPayer());
    }

    @Override
    @Transactional
    public Activation activer(UUID devisId, String moyen) {
        var ligne = jdbc.sql("SELECT id, numero, statut, client_id FROM souscription.contrat WHERE devis_id = :d FOR UPDATE")
                .param("d", devisId).query((rs, n) -> new Object[] {rs.getObject("id", UUID.class), rs.getString("numero"),
                        rs.getString("statut"), rs.getObject("client_id", UUID.class)}).optional()
                .orElseThrow(() -> new IllegalStateException("Aucun contrat pour le devis " + devisId));
        var id = (UUID) ligne[0];
        var numero = (String) ligne[1];
        if ("ACTIF".equals(ligne[2]) || "ANNULE".equals(ligne[2])) {
            return new Activation(id, numero, true);   // doublon, ou contrat annulé entre-temps : à rembourser (BO-T8)
        }
        var maintenant = horloge.maintenant();
        jdbc.sql("UPDATE souscription.contrat SET statut = 'ACTIF', moyen_paiement = :m, paye_le = :le WHERE id = :id")
                .param("m", moyen).param("le", DevisJdbc.utc(maintenant)).param("id", id).update();
        jdbc.sql("UPDATE souscription.devis SET contrat_id = :c WHERE id = :d").param("c", id).param("d", devisId).update();
        objets.depuisDevis(devisId);
        codesPromo.apresPaiement(devisId);
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CONTRAT_ACTIVE").parActeur((UUID) ligne[3], null)
                .surCible("contrat", id.toString()).avecDetails(Map.of("numero", numero, "le", maintenant.toString())));
        return new Activation(id, numero, false);
    }

    @Override
    @Transactional(readOnly = true)
    public ContratSuivi contratVisible(UUID contratId) {
        var l = contrats.trouver(contratId);
        if (contrats.estClient()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Réservé au back office.");
        }
        var devisId = jdbc.sql("SELECT devis_id FROM souscription.contrat WHERE id = :id").param("id", contratId).query(UUID.class).single();
        return new ContratSuivi(contratId, devisId, l.numero(), l.statut().name(), l.totalPaye());
    }

    @Override
    @Transactional
    public void annuler(UUID contratId, String motif, UUID auteur) {
        var suivi = contratVisible(contratId);
        var n = jdbc.sql("""
                UPDATE souscription.contrat SET statut = 'ANNULE', annule_le = :le, annule_par = :a, motif_annulation = :m
                WHERE id = :id AND statut IN ('ACTIF', 'EN_ATTENTE_PAIEMENT')
                """).param("id", contratId).param("le", DevisJdbc.utc(horloge.maintenant())).param("a", auteur).param("m", motif).update();
        if (n == 0) {
            throw new ErreurMetier(CodeErreur.CONTRAT_NON_ANNULABLE, "Seul un contrat actif ou en attente de paiement peut être annulé.");
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CONTRAT_ANNULE").parActeur(auteur, null)
                .surCible("contrat", contratId.toString()).avecDetails(Map.of("numero", suivi.numero(), "motif", motif)));
    }

    @Override
    @Transactional(readOnly = true)
    public Ventes ventes(java.time.LocalDate du, java.time.LocalDate au, UUID operateurId) {
        var fuseau = horloge.fuseau();
        var params = new java.util.HashMap<String, Object>();
        params.put("du", du.atStartOfDay(fuseau).toOffsetDateTime());
        params.put("au", au.plusDays(1).atStartOfDay(fuseau).toOffsetDateTime());
        params.put("aujourdhui", horloge.aujourdhui());
        params.put("fuseau", fuseau.getId());
        var portee = operateurId == null ? "" : " AND d.operateur_id = :operateur";
        if (operateurId != null) {
            params.put("operateur", operateurId);
        }
        var de = " FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id"
                + " WHERE c.paye_le >= :du AND c.paye_le < :au AND c.statut <> 'ANNULE'" + portee;
        var total = jdbc.sql("SELECT count(*), coalesce(sum(d.total_a_payer), 0)" + de).params(params)
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).single();
        var actifs = jdbc.sql("""
                SELECT count(*) FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id
                WHERE c.statut = 'ACTIF' AND c.date_fin >= :aujourdhui""" + portee).params(params).query(Long.class).single();
        var parCompagnie = jdbc.sql("SELECT d.compagnie_code, max(d.compagnie_nom), count(*), sum(d.total_a_payer)" + de
                + " GROUP BY d.compagnie_code ORDER BY 4 DESC").params(params)
                .query((rs, n) -> new VentesCompagnie(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getLong(4))).list();
        var parJour = jdbc.sql("SELECT (c.paye_le AT TIME ZONE :fuseau)::date AS jour, count(*), sum(d.total_a_payer)" + de
                + " GROUP BY 1 ORDER BY 1").params(params)
                .query((rs, n) -> new VentesJour(rs.getObject(1, java.time.LocalDate.class), rs.getLong(2), rs.getLong(3))).list();
        return new Ventes(total[0], total[1], actifs, parCompagnie, parJour);
    }

    private UUID creerContrat(DevisJdbc.Ligne d) {
        var id = UUID.randomUUID();
        var compteur = jdbc.sql("SELECT nextval('souscription.contrat_numero')").query(Long.class).single();
        var numero = String.format("W24-AUTO-%d-%06d", horloge.aujourdhui().getYear(), compteur);
        jdbc.sql("""
                INSERT INTO souscription.contrat (id, numero, devis_id, client_id, immatriculation_cle, date_debut, date_fin, statut, cree_le)
                VALUES (:id, :n, :d, :c, :k, :debut, :fin, 'EN_ATTENTE_PAIEMENT', :m)
                """).param("id", id).param("n", numero).param("d", d.id()).param("c", d.clientId()).param("k", d.immatriculationCle())
                .param("debut", d.dateDebut()).param("fin", d.dateFin()).param("m", DevisJdbc.utc(horloge.maintenant())).update();
        return id;
    }
}
