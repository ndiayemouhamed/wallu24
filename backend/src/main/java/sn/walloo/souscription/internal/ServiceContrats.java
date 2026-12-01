package sn.walloo.souscription.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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
import sn.walloo.souscription.internal.MessagesSouscription.PageContrats;
import sn.walloo.souscription.internal.MessagesSouscription.SyntheseContrats;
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

    /** Filtres de la liste et de l'export : statut, recherche (numéro ou immatriculation), période de souscription. */
    record Filtres(StatutContrat statut, String recherche, LocalDate du, LocalDate au) {}

    static final int MAX_EXPORT = 10_000;

    @Transactional(readOnly = true)
    PageContrats lister(Integer page, Integer taille, Filtres f) {
        var p = page == null ? 0 : page;
        var t = taille == null ? 20 : taille;
        if (p < 0 || t < 1 || t > 100) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.",
                    p < 0 ? "page" : "taille", p < 0 ? "doit être positif ou nul" : "entre 1 et 100");
        }
        var u = utilisateurs.exiger();
        var params = new HashMap<String, Object>();
        var where = new ArrayList<String>();
        portee(u, where, params);
        params.put("aujourdhui", horloge.aujourdhui());
        periode(f, where, params);
        var synthese = u.profils().contains(ServiceDevis.PROFIL_CLIENT) ? null : synthese(clause(where), params);
        filtrer(f, where, params);
        var clause = clause(where);
        var total = jdbc.sql("SELECT count(*)" + FROM + clause).params(params).query(Long.class).single();
        params.put("limite", t);
        params.put("decalage", (long) p * t);
        var contenu = jdbc.sql(SELECT + clause + " ORDER BY c.cree_le DESC, c.numero DESC LIMIT :limite OFFSET :decalage")
                .params(params).query(this::ligne).list().stream().map(this::contrat).toList();
        return new PageContrats(p, t, total, (int) ((total + t - 1) / t), contenu, synthese);
    }

    /** Export CSV (séparateur « ; », UTF-8 avec BOM pour Excel) : comptes de back office seulement. */
    @Transactional(readOnly = true)
    String exporter(Filtres f) {
        var u = utilisateurs.exiger();
        if (u.profils().contains(ServiceDevis.PROFIL_CLIENT)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "L'export est réservé au back office.");
        }
        var params = new HashMap<String, Object>();
        var where = new ArrayList<String>();
        portee(u, where, params);
        params.put("aujourdhui", horloge.aujourdhui());
        periode(f, where, params);
        filtrer(f, where, params);
        params.put("limite", MAX_EXPORT);
        var lignes = jdbc.sql(SELECT + clause(where) + " ORDER BY c.cree_le DESC, c.numero DESC LIMIT :limite")
                .params(params).query(this::ligne).list();
        var csv = new StringBuilder("\uFEFF");
        csv.append("Numéro;Souscrit le;Statut;Prénom;Nom;Téléphone;Immatriculation;Compagnie;Réseau;Début;Fin;"
                + "Prime TTC;Frais d'opération;Total payé;Moyen de paiement;Payé le\r\n");
        for (var l : lignes) {
            var c = contrat(l);
            var champs = new String[] {c.numero(), c.creeLe().toString(), c.statut().name(), c.assure().prenom(), c.assure().nom(),
                c.assure().telephone(), c.vehicule().has("immatriculation") ? c.vehicule().get("immatriculation").asString() : "", c.compagnie().nom(),
                c.reseau() == null ? "" : c.reseau().nom(), c.dateDebut().toString(), c.dateFin().toString(),
                Long.toString(c.primeTtc()), Long.toString(c.fraisOperation()), Long.toString(c.totalPaye()),
                c.paiement() == null ? "" : c.paiement().moyen(), c.paiement() == null ? "" : c.paiement().payeLe().toString()};
            for (int i = 0; i < champs.length; i++) {
                if (i > 0) {
                    csv.append(';');
                }
                csv.append(cellule(champs[i]));
            }
            csv.append("\r\n");
        }
        return csv.toString();
    }

    /** Cellule CSV : guillemets si besoin ; neutralise les formules (=, +, -, @) à l'ouverture dans un tableur. */
    static String cellule(String v) {
        if (v == null) {
            return "";
        }
        var t = !v.isEmpty() && "=+-@".indexOf(v.charAt(0)) >= 0 && !v.matches("^\\+[0-9]+$") ? "'" + v : v;
        return t.matches(".*[;\"\\r\\n].*") ? "\"" + t.replace("\"", "\"\"") + "\"" : t;
    }

    private SyntheseContrats synthese(String clause, HashMap<String, Object> params) {
        return jdbc.sql("""
                SELECT count(*) FILTER (WHERE %1$s = 'ACTIF') AS actifs,
                       coalesce(sum(d.prime_ttc) FILTER (WHERE c.statut = 'ACTIF'), 0) AS primes,
                       coalesce(sum(d.frais_operation) FILTER (WHERE c.statut = 'ACTIF'), 0) AS frais,
                       count(*) FILTER (WHERE c.statut = 'EN_ATTENTE_PAIEMENT') AS attente""".formatted(STATUT) + FROM + clause)
                .params(params)
                .query((rs, n) -> new SyntheseContrats(rs.getLong("actifs"), rs.getLong("primes"), rs.getLong("frais"), rs.getLong("attente")))
                .single();
    }

    private static void periode(Filtres f, ArrayList<String> where, HashMap<String, Object> params) {
        if (f.du() != null && f.au() != null && f.au().isBefore(f.du())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Période invalide.", "au", "doit suivre la date de début");
        }
        // Heure de Dakar = UTC.
        if (f.du() != null) {
            where.add("c.cree_le >= :du");
            params.put("du", f.du().atStartOfDay().atOffset(ZoneOffset.UTC));
        }
        if (f.au() != null) {
            where.add("c.cree_le < :au");
            params.put("au", f.au().plusDays(1).atStartOfDay().atOffset(ZoneOffset.UTC));
        }
    }

    private static void filtrer(Filtres f, ArrayList<String> where, HashMap<String, Object> params) {
        if (f.statut() != null) {
            where.add(STATUT + " = :statut");
            params.put("statut", f.statut().name());
        }
        var q = f.recherche() == null ? "" : f.recherche().strip();
        if (q.length() >= 2) {
            var cle = ServiceDevis.cleImmatriculation(q);
            where.add(cle.isEmpty() ? "c.numero ILIKE :q" : "(c.numero ILIKE :q OR c.immatriculation_cle LIKE :cle)");
            params.put("q", "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
            params.put("cle", "%" + cle + "%");
        }
    }

    private static String clause(ArrayList<String> where) {
        return where.isEmpty() ? "" : " WHERE " + String.join(" AND ", where);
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

    private static final String FROM = " FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id";

    private static final String SELECT = """
            SELECT c.id, c.numero, %s AS statut_affiche, c.client_id, c.date_debut, c.date_fin, c.cree_le, c.moyen_paiement, c.paye_le,
                   d.compagnie_code, d.compagnie_nom, d.vehicule, d.lignes, d.total_a_payer, d.prime_ttc, d.frais_operation, d.reseau_code, d.reseau_nom
            FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id""".formatted(STATUT);

    record Ligne(UUID id, String numero, StatutContrat statut, UUID clientId, LocalDate dateDebut, LocalDate dateFin, Instant creeLe,
                 String compagnieCode, String compagnieNom, String vehicule, String lignes, long totalPaye,
                 String reseauCode, String reseauNom, String moyenPaiement, Instant payeLe, long primeTtc, long fraisOperation) {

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
                rs.getObject("paye_le", OffsetDateTime.class) == null ? null : rs.getObject("paye_le", OffsetDateTime.class).toInstant(),
                rs.getLong("prime_ttc"), rs.getLong("frais_operation"));
    }

    Contrat contrat(Ligne l) {
        var i = clients.identite(l.clientId());
        return new Contrat(l.id(), l.numero(), l.statut(), new Compagnie(l.compagnieCode(), l.compagnieNom()), json.readTree(l.vehicule()),
                json.readTree(l.lignes()), l.dateDebut(), l.dateFin(), l.totalPaye(), new Assure(i.prenom(), i.nom(), i.telephone()),
                l.reseauCode() == null ? null : new ReseauVendeur(l.reseauCode(), l.reseauNom()), l.attestationDisponible(), l.creeLe(),
                l.moyenPaiement() == null ? null : new PaiementContrat(l.moyenPaiement(), l.payeLe()), l.primeTtc(), l.fraisOperation());
    }
}
