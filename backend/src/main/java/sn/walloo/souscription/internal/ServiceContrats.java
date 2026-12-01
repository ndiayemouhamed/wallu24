package sn.walloo.souscription.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.iam.api.Clients;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.souscription.internal.MessagesSouscription.Assure;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;
import sn.walloo.souscription.internal.MessagesSouscription.Page;
import sn.walloo.souscription.internal.MessagesSouscription.PaiementContrat;
import sn.walloo.souscription.internal.MessagesSouscription.ReseauVendeur;
import sn.walloo.souscription.internal.MessagesSouscription.StatutContrat;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consultation des contrats (L2-T6). Un client voit les siens ; un compte de back office qui suit la
 * base contrats (permission 39sb), ceux de son opérateur ; la plateforme, tous. Un contrat actif dont
 * la date de fin est passée s'affiche EXPIRE.
 */
@Service
class ServiceContrats {

    static final String SUIVRE_BASE_CONTRATS = "39sb";

    /** Statut affiché, calculé : ACTIF au-delà de la date de fin devient EXPIRE. */
    private static final String STATUT = "CASE WHEN c.statut = 'ACTIF' AND c.date_fin < :aujourdhui THEN 'EXPIRE' ELSE c.statut END";

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Clients clients;
    private final Horloge horloge;
    private final JsonMapper json;

    ServiceContrats(JdbcClient jdbc, UtilisateurCourant utilisateurs, Clients clients, Horloge horloge, JsonMapper json) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.clients = clients;
        this.horloge = horloge;
        this.json = json;
    }

    record Detail(Contrat contrat, String compagnieNom) {}

    @Transactional(readOnly = true)
    Page<Contrat> lister(Integer page, Integer taille, StatutContrat statut) {
        var p = page == null ? 0 : page;
        var t = taille == null ? 20 : taille;
        if (p < 0 || t < 1 || t > 100) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.",
                    p < 0 ? "page" : "taille", p < 0 ? "doit être positif ou nul" : "entre 1 et 100");
        }
        var params = new HashMap<String, Object>();
        var where = new ArrayList<String>();
        portee(utilisateurs.exiger(), where, params);
        params.put("aujourdhui", horloge.aujourdhui());
        if (statut != null) {
            where.add(STATUT + " = :statut");
            params.put("statut", statut.name());
        }
        var clause = where.isEmpty() ? "" : " WHERE " + String.join(" AND ", where);
        var total = jdbc.sql("SELECT count(*) FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id" + clause)
                .params(params).query(Long.class).single();
        params.put("limite", t);
        params.put("decalage", (long) p * t);
        var contenu = jdbc.sql(SELECT + clause + " ORDER BY c.cree_le DESC, c.numero DESC LIMIT :limite OFFSET :decalage")
                .params(params).query(this::ligne).list().stream().map(this::contrat).toList();
        return new Page<>(p, t, total, (int) ((total + t - 1) / t), contenu);
    }

    @Transactional(readOnly = true)
    Contrat lire(UUID id) {
        return contrat(trouver(id));
    }

    /** Ligne visible par l'utilisateur, sinon 404 (on ne révèle pas l'existence d'un contrat d'autrui). */
    Ligne trouver(UUID id) {
        var params = new HashMap<String, Object>();
        var where = new ArrayList<String>();
        portee(utilisateurs.exiger(), where, params);
        where.add("c.id = :id");
        params.put("id", id);
        params.put("aujourdhui", horloge.aujourdhui());
        return jdbc.sql(SELECT + " WHERE " + String.join(" AND ", where)).params(params).query(this::ligne).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Contrat introuvable."));
    }

    private static void portee(Utilisateur u, ArrayList<String> where, HashMap<String, Object> params) {
        if (u.profils().contains(ServiceDevis.PROFIL_CLIENT)) {
            where.add("c.client_id = :client");
            params.put("client", u.compteId());
        } else if (u.porteeGlobale()) {
            // tous les contrats
        } else if (u.aPermission(SUIVRE_BASE_CONTRATS) && u.operateurId() != null) {
            where.add("d.operateur_id = :operateur");
            params.put("operateur", u.operateurId());
        } else {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Ce compte ne peut pas consulter les contrats.");
        }
    }

    private static final String SELECT = """
            SELECT c.id, c.numero, %s AS statut_affiche, c.client_id, c.date_debut, c.date_fin, c.cree_le, c.moyen_paiement, c.paye_le,
                   d.compagnie_code, d.compagnie_nom, d.vehicule, d.lignes, d.total_a_payer, d.reseau_code, d.reseau_nom
            FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id""".formatted(STATUT);

    record Ligne(UUID id, String numero, StatutContrat statut, UUID clientId, LocalDate dateDebut, LocalDate dateFin, Instant creeLe,
                 String compagnieCode, String compagnieNom, String vehicule, String lignes, long totalPaye,
                 String reseauCode, String reseauNom, String moyenPaiement, Instant payeLe) {

        boolean attestationDisponible() {
            return statut == StatutContrat.ACTIF || statut == StatutContrat.EXPIRE;
        }
    }

    private Ligne ligne(ResultSet rs, int n) throws SQLException {
        return new Ligne(rs.getObject("id", UUID.class), rs.getString("numero"), StatutContrat.valueOf(rs.getString("statut_affiche")),
                rs.getObject("client_id", UUID.class), rs.getObject("date_debut", LocalDate.class), rs.getObject("date_fin", LocalDate.class),
                rs.getObject("cree_le", OffsetDateTime.class).toInstant(), rs.getString("compagnie_code"), rs.getString("compagnie_nom"),
                rs.getString("vehicule"), rs.getString("lignes"), rs.getLong("total_a_payer"), rs.getString("reseau_code"),
                rs.getString("reseau_nom"), rs.getString("moyen_paiement"),
                rs.getObject("paye_le", OffsetDateTime.class) == null ? null : rs.getObject("paye_le", OffsetDateTime.class).toInstant());
    }

    Contrat contrat(Ligne l) {
        var i = clients.identite(l.clientId());
        return new Contrat(l.id(), l.numero(), l.statut(), new Compagnie(l.compagnieCode(), l.compagnieNom()), json.readTree(l.vehicule()),
                json.readTree(l.lignes()), l.dateDebut(), l.dateFin(), l.totalPaye(), new Assure(i.prenom(), i.nom(), i.telephone()),
                l.reseauCode() == null ? null : new ReseauVendeur(l.reseauCode(), l.reseauNom()), l.attestationDisponible(), l.creeLe(),
                l.moyenPaiement() == null ? null : new PaiementContrat(l.moyenPaiement(), l.payeLe()));
    }
}
