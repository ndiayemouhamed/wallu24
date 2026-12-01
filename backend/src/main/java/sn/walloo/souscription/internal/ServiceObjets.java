package sn.walloo.souscription.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.souscription.internal.MessagesObjets.AssuranceObjet;
import sn.walloo.souscription.internal.MessagesObjets.Objet;
import sn.walloo.souscription.internal.MessagesObjets.ObjetDemande;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import tools.jackson.databind.json.JsonMapper;

/**
 * Mes objets (L2-T19) : les véhicules du client. Un véhicule payé y entre à l'activation du contrat,
 * sans saisie ; un véhicule ajouté à la main garde ce que le client a écrit, et prend le véhicule du
 * contrat quand il est assuré. L'assurance affichée est le contrat actif en cours ou programmé de la
 * plaque, pour ce client seulement.
 */
@Service
class ServiceObjets {

    private final JdbcClient jdbc;
    private final ServiceDevis devis;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final JsonMapper json;

    ServiceObjets(JdbcClient jdbc, ServiceDevis devis, Horloge horloge, JournalAudit journal, JsonMapper json) {
        this.jdbc = jdbc;
        this.devis = devis;
        this.horloge = horloge;
        this.journal = journal;
        this.json = json;
    }

    @Transactional(readOnly = true)
    List<Objet> lister() {
        return jdbc.sql(SELECT + " WHERE o.client_id = :client ORDER BY o.cree_le DESC, o.immatriculation")
                .param("client", devis.client().compteId()).param("aujourdhui", horloge.aujourdhui())
                .query(this::objet).list();
    }

    @Transactional(readOnly = true)
    Objet lire(UUID id) {
        return trouver(id, devis.client().compteId());
    }

    @Transactional
    Objet ajouter(ObjetDemande d) {
        var client = devis.client().compteId();
        verifierAnnee(d);
        var id = UUID.randomUUID();
        var maintenant = DevisJdbc.utc(horloge.maintenant());
        try {
            jdbc.sql("""
                    INSERT INTO souscription.objet (id, client_id, immatriculation, immatriculation_cle, marque, modele, annee,
                                                    puissance_fiscale_cv, fin_visite_technique, cree_le, modifie_le)
                    VALUES (:id, :client, :immat, :cle, :marque, :modele, :annee, :cv, :vt, :m, :m)
                    """).params(colonnes(d)).param("id", id).param("client", client).param("m", maintenant).update();
        } catch (DuplicateKeyException e) {
            throw dejaDansMesObjets();
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.OBJET_AJOUTE").parActeur(client, null).surCible("objet", id.toString()));
        return trouver(id, client);
    }

    @Transactional
    Objet modifier(UUID id, ObjetDemande d) {
        var client = devis.client().compteId();
        var actuel = trouver(id, client);
        verifierAnnee(d);
        var cle = ServiceDevis.cleImmatriculation(d.immatriculation());
        if (!cle.equals(ServiceDevis.cleImmatriculation(actuel.immatriculation())) && aUnContrat(client, actuel.immatriculation())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce véhicule a un contrat : son immatriculation ne peut plus changer.",
                    "immatriculation", "fixée par le contrat");
        }
        try {
            jdbc.sql("""
                    UPDATE souscription.objet SET immatriculation = :immat, immatriculation_cle = :cle, marque = :marque, modele = :modele,
                           annee = :annee, puissance_fiscale_cv = :cv, fin_visite_technique = :vt, modifie_le = :m
                    WHERE id = :id AND client_id = :client
                    """).params(colonnes(d)).param("id", id).param("client", client)
                    .param("m", DevisJdbc.utc(horloge.maintenant())).update();
        } catch (DuplicateKeyException e) {
            throw dejaDansMesObjets();
        }
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.OBJET_MODIFIE").parActeur(client, null).surCible("objet", id.toString()));
        return trouver(id, client);
    }

    /**
     * Paiement confirmé : le véhicule du devis entre dans Mes objets (ou y est mis à jour avec les
     * données du contrat), sans saisie du client.
     */
    void depuisDevis(UUID devisId) {
        var maintenant = DevisJdbc.utc(horloge.maintenant());
        jdbc.sql("""
                INSERT INTO souscription.objet (id, client_id, immatriculation, immatriculation_cle, annee, puissance_fiscale_cv,
                                                vehicule, cree_le, modifie_le)
                SELECT :id, d.client_id, d.vehicule ->> 'immatriculation', d.immatriculation_cle, (d.vehicule ->> 'annee')::integer,
                       (d.vehicule ->> 'puissanceFiscaleCv')::integer, d.vehicule, :m, :m
                FROM souscription.devis d WHERE d.id = :devis
                ON CONFLICT (client_id, immatriculation_cle) DO UPDATE
                SET annee = EXCLUDED.annee, puissance_fiscale_cv = EXCLUDED.puissance_fiscale_cv, vehicule = EXCLUDED.vehicule,
                    modifie_le = EXCLUDED.modifie_le
                """).param("id", UUID.randomUUID()).param("devis", devisId).param("m", maintenant).update();
    }

    private Objet trouver(UUID id, UUID client) {
        return jdbc.sql(SELECT + " WHERE o.id = :id AND o.client_id = :client").param("id", id).param("client", client)
                .param("aujourdhui", horloge.aujourdhui()).query(this::objet).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Véhicule introuvable."));
    }

    private boolean aUnContrat(UUID client, String immatriculation) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM souscription.contrat WHERE client_id = :c AND immatriculation_cle = :k AND statut = 'ACTIF')")
                .param("c", client).param("k", ServiceDevis.cleImmatriculation(immatriculation)).query(Boolean.class).single();
    }

    private void verifierAnnee(ObjetDemande d) {
        var max = horloge.aujourdhui().getYear() + 1;
        if (d.annee() > max) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Année du véhicule invalide.", "annee", "au plus " + max);
        }
    }

    private static ErreurMetier dejaDansMesObjets() {
        return ErreurMetier.surChamp(CodeErreur.VALEUR_DEJA_UTILISEE, "Ce véhicule est déjà dans vos objets.", "immatriculation",
                "déjà enregistrée");
    }

    private static Map<String, Object> colonnes(ObjetDemande d) {
        var m = new java.util.HashMap<String, Object>();
        m.put("immat", d.immatriculation().strip());
        m.put("cle", ServiceDevis.cleImmatriculation(d.immatriculation()));
        m.put("marque", vide(d.marque()));
        m.put("modele", vide(d.modele()));
        m.put("annee", d.annee());
        m.put("cv", d.puissanceFiscaleCv());
        m.put("vt", d.finVisiteTechnique());
        return m;
    }

    private static String vide(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    /** Objet, son contrat actif en cours ou à venir (le plus proche), et la carte grise déposée pour un contrat. */
    private static final String SELECT = """
            SELECT o.id, o.immatriculation, o.marque, o.modele, o.annee, o.puissance_fiscale_cv, o.fin_visite_technique, o.vehicule,
                   o.cree_le, a.id AS contrat_id, a.numero, a.date_debut, a.date_fin, a.compagnie_code, a.compagnie_nom, a.lignes,
                   EXISTS (SELECT 1 FROM souscription.piece p JOIN souscription.devis dv ON dv.id = p.devis_id
                           WHERE dv.client_id = o.client_id AND dv.immatriculation_cle = o.immatriculation_cle
                             AND dv.contrat_id IS NOT NULL AND p.type = 'CARTE_GRISE_RECTO') AS carte_grise
            FROM souscription.objet o
            LEFT JOIN LATERAL (
                SELECT c.id, c.numero, c.date_debut, c.date_fin, d.compagnie_code, d.compagnie_nom, d.lignes
                FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id
                WHERE c.client_id = o.client_id AND c.immatriculation_cle = o.immatriculation_cle
                  AND c.statut = 'ACTIF' AND c.date_fin >= :aujourdhui
                ORDER BY c.date_debut LIMIT 1) a ON true""";

    private Objet objet(ResultSet rs, int n) throws SQLException {
        AssuranceObjet assurance = null;
        var contrat = rs.getObject("contrat_id", UUID.class);
        if (contrat != null) {
            var garanties = new ArrayList<String>();
            for (var l : json.readTree(rs.getString("lignes"))) {
                if ("ACCORDEE".equals(l.path("statut").asString())) {
                    garanties.add(l.path("garantie").path("code").asString());
                }
            }
            assurance = new AssuranceObjet(contrat, rs.getString("numero"), new Compagnie(rs.getString("compagnie_code"), rs.getString("compagnie_nom")),
                    garanties, rs.getObject("date_debut", LocalDate.class), rs.getObject("date_fin", LocalDate.class), true);
        }
        var vehicule = rs.getString("vehicule");
        return new Objet(rs.getObject("id", UUID.class), rs.getString("immatriculation"), rs.getString("marque"), rs.getString("modele"),
                rs.getInt("annee"), rs.getInt("puissance_fiscale_cv"), rs.getObject("fin_visite_technique", LocalDate.class),
                vehicule == null ? null : json.readTree(vehicule), assurance, rs.getBoolean("carte_grise"),
                rs.getObject("cree_le", OffsetDateTime.class).toInstant());
    }
}
