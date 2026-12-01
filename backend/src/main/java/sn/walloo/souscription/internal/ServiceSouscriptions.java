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

    ServiceSouscriptions(DevisJdbc devis, ServiceDevis serviceDevis, JdbcClient jdbc, Horloge horloge, JournalAudit journal,
                         ServiceObjets objets) {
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
        if ("ACTIF".equals(ligne[2])) {
            return new Activation(id, numero, true);
        }
        var maintenant = horloge.maintenant();
        jdbc.sql("UPDATE souscription.contrat SET statut = 'ACTIF', moyen_paiement = :m, paye_le = :le WHERE id = :id")
                .param("m", moyen).param("le", DevisJdbc.utc(maintenant)).param("id", id).update();
        jdbc.sql("UPDATE souscription.devis SET contrat_id = :c WHERE id = :d").param("c", id).param("d", devisId).update();
        objets.depuisDevis(devisId);
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.CONTRAT_ACTIVE").parActeur((UUID) ligne[3], null)
                .surCible("contrat", id.toString()).avecDetails(Map.of("numero", numero, "le", maintenant.toString())));
        return new Activation(id, numero, false);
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
