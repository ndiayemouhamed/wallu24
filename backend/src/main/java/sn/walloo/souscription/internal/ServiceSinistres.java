package sn.walloo.souscription.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.StockageObjets;
import sn.walloo.iam.api.Clients;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.souscription.internal.MessagesSinistres.Compteurs;
import sn.walloo.souscription.internal.MessagesSinistres.Conducteur;
import sn.walloo.souscription.internal.MessagesSinistres.Constat;
import sn.walloo.souscription.internal.MessagesSinistres.ContratSinistre;
import sn.walloo.souscription.internal.MessagesSinistres.PageSinistres;
import sn.walloo.souscription.internal.MessagesSinistres.PhotoSinistre;
import sn.walloo.souscription.internal.MessagesSinistres.Position;
import sn.walloo.souscription.internal.MessagesSinistres.Sinistre;
import sn.walloo.souscription.internal.MessagesSinistres.SinistreDemande;
import sn.walloo.souscription.internal.MessagesSinistres.StatutSinistre;
import sn.walloo.souscription.internal.MessagesSinistres.Suivi;
import sn.walloo.souscription.internal.MessagesSinistres.SuiviDemande;
import sn.walloo.souscription.internal.MessagesSinistres.Temoin;
import sn.walloo.souscription.internal.MessagesSinistres.Tiers;
import sn.walloo.souscription.internal.MessagesSinistres.TypeSinistre;
import sn.walloo.souscription.internal.MessagesSinistres.ZoneDegat;
import sn.walloo.souscription.internal.MessagesSouscription.Assure;
import sn.walloo.souscription.internal.MessagesSouscription.Compagnie;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Déclaration de sinistre par le client (fiche simplifiée) : l'assuré, le véhicule et l'assureur
 * viennent du contrat. Le contrat doit être payé et couvrir la date du sinistre, qui n'est pas dans
 * le futur. Les photos (JPEG ou PNG, 5 Mo, 6 au plus) s'ajoutent après l'envoi de la déclaration.
 */
@Service
class ServiceSinistres {

    static final int PHOTOS_MAX = 6;
    /** Permission « Gérer les sinistres déclarés » (docs/rbac). */
    static final String GERER_SINISTRES = "40gs";
    static final Set<String> FORMATS_PHOTO = Set.of(ServicePieces.JPEG, ServicePieces.PNG);

    private final JdbcClient jdbc;
    private final ServiceDevis devis;
    private final StockageObjets stockage;
    private final Horloge horloge;
    private final JournalAudit journal;
    private final JsonMapper json;
    private final UtilisateurCourant utilisateurs;
    private final Clients clients;

    ServiceSinistres(JdbcClient jdbc, ServiceDevis devis, StockageObjets stockage, Horloge horloge, JournalAudit journal, JsonMapper json,
                     UtilisateurCourant utilisateurs, Clients clients) {
        this.utilisateurs = utilisateurs;
        this.clients = clients;
        this.jdbc = jdbc;
        this.devis = devis;
        this.stockage = stockage;
        this.horloge = horloge;
        this.journal = journal;
        this.json = json;
    }

    private record Periode(String statut, LocalDate debut, LocalDate fin) {}

    @Transactional
    Sinistre declarer(UUID contratId, SinistreDemande d) {
        var client = devis.client().compteId();
        var contrat = jdbc.sql("SELECT statut, date_debut, date_fin FROM souscription.contrat WHERE id = :id AND client_id = :client")
                .param("id", contratId).param("client", client)
                .query((rs, n) -> new Periode(rs.getString("statut"), rs.getObject("date_debut", LocalDate.class),
                        rs.getObject("date_fin", LocalDate.class)))
                .optional().orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Contrat introuvable."));
        if (d.date().isAfter(horloge.aujourdhui())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "La date du sinistre est dans le futur.", "date", "au plus aujourd'hui");
        }
        if (!"ACTIF".equals(contrat.statut()) || d.date().isBefore(contrat.debut()) || d.date().isAfter(contrat.fin())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce contrat ne couvrait pas cette date.", "date",
                    "hors de la période du contrat");
        }
        var id = UUID.randomUUID();
        var compteur = jdbc.sql("SELECT nextval('souscription.sinistre_numero')").query(Long.class).single();
        var numero = String.format("SIN-%d-%06d", horloge.aujourdhui().getYear(), compteur);
        var p = new java.util.HashMap<String, Object>();
        p.put("id", id);
        p.put("numero", numero);
        p.put("contrat", contratId);
        p.put("client", client);
        p.put("type", d.type().name());
        p.put("date", d.date());
        p.put("heure", d.heure());
        p.put("lieu", d.lieu().strip());
        p.put("lat", d.position() == null ? null : d.position().latitude());
        p.put("lon", d.position() == null ? null : d.position().longitude());
        p.put("conducteur", d.conducteur() == null ? null : json.writeValueAsString(d.conducteur()));
        p.put("tiers", d.tiers() == null ? null : json.writeValueAsString(d.tiers()));
        p.put("blesses", d.blesses());
        p.put("constat", d.constat().name());
        p.put("temoins", json.writeValueAsString(d.temoins() == null ? List.of() : d.temoins()));
        p.put("zones", json.writeValueAsString(d.zones() == null ? List.of() : d.zones().stream().distinct().toList()));
        p.put("circonstances", d.circonstances() == null || d.circonstances().isBlank() ? null : d.circonstances().strip());
        p.put("statut", StatutSinistre.ENVOYEE.name());
        p.put("m", DevisJdbc.utc(horloge.maintenant()));
        jdbc.sql("""
                INSERT INTO souscription.sinistre (id, numero, contrat_id, client_id, type, date_sinistre, heure_sinistre, lieu, latitude, longitude, conducteur,
                                                   tiers, blesses, constat, temoins, zones, circonstances, statut, declare_le)
                VALUES (:id, :numero, :contrat, :client, :type, :date, :heure, :lieu, :lat, :lon, CAST(:conducteur AS jsonb), CAST(:tiers AS jsonb),
                        :blesses, :constat, CAST(:temoins AS jsonb), CAST(:zones AS jsonb), :circonstances, :statut, :m)
                """).params(p).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.SINISTRE_DECLARE").parActeur(client, null)
                .surCible("sinistre", id.toString()).avecDetails(Map.of("contrat", contratId.toString(), "type", d.type().name())));
        return trouver(id, client);
    }

    /** Client : ses déclarations ; plateforme : toutes ; opérateur avec 40gs : celles de ses contrats. */
    @Transactional(readOnly = true)
    PageSinistres lister(Integer page, Integer taille, StatutSinistre statut, String recherche) {
        var p = page == null ? 0 : page;
        var t = taille == null ? 20 : taille;
        if (p < 0 || t < 1 || t > 100) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.",
                    p < 0 ? "page" : "taille", p < 0 ? "doit être positif ou nul" : "entre 1 et 100");
        }
        var params = new HashMap<String, Object>();
        var portee = new ArrayList<String>();
        portee(utilisateurs.exiger(), portee, params);
        var base = portee.isEmpty() ? "" : " WHERE " + String.join(" AND ", portee);
        var compteurs = jdbc.sql("SELECT s.statut, count(*) AS n" + FROM + base + " GROUP BY s.statut").params(params)
                .query((rs, n) -> Map.entry(rs.getString("statut"), rs.getLong("n"))).list().stream()
                .collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        var where = new ArrayList<>(portee);
        if (statut != null) {
            where.add("s.statut = :statut");
            params.put("statut", statut.name());
        }
        if (recherche != null && !recherche.isBlank()) {
            where.add("(s.numero ILIKE :q OR replace(replace(d.vehicule ->> 'immatriculation', '-', ''), ' ', '') ILIKE :qp)");
            params.put("q", "%" + recherche.strip() + "%");
            params.put("qp", "%" + ServiceDevis.cleImmatriculation(recherche) + "%");
        }
        var clause = where.isEmpty() ? "" : " WHERE " + String.join(" AND ", where);
        var total = jdbc.sql("SELECT count(*)" + FROM + clause).params(params).query(Long.class).single();
        params.put("limite", t);
        params.put("decalage", (long) p * t);
        var contenu = jdbc.sql(SELECT + clause + " ORDER BY s.declare_le DESC, s.numero DESC LIMIT :limite OFFSET :decalage")
                .params(params).query(this::ligne).list().stream().map(this::sinistre).toList();
        return new PageSinistres(p, t, total, (int) ((total + t - 1) / t), contenu,
                new Compteurs(compteurs.getOrDefault("ENVOYEE", 0L), compteurs.getOrDefault("EN_COURS", 0L), compteurs.getOrDefault("CLOS", 0L)));
    }

    @Transactional(readOnly = true)
    Sinistre lire(UUID id) {
        return sinistre(visible(id));
    }

    /** Photo d'une déclaration visible par le compte. */
    @Transactional(readOnly = true)
    StockageObjets.Objet photo(UUID id, UUID photoId) {
        visible(id);
        var cle = jdbc.sql("SELECT cle_stockage FROM souscription.sinistre_photo WHERE id = :p AND sinistre_id = :s")
                .param("p", photoId).param("s", id).query(String.class).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Photo introuvable."));
        return stockage.lire(cle).orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Photo introuvable."));
    }

    /**
     * Suivi en back office (permission 40gs, ou plateforme) : EN_COURS puis CLOS, avec un message
     * au client. Un sinistre clos ne change plus ; le même statut peut être repris pour un nouveau message.
     */
    @Transactional
    Sinistre suivre(UUID id, SuiviDemande d) {
        var u = utilisateurs.exiger();
        if (u.profils().contains(ServiceDevis.PROFIL_CLIENT) || !(u.porteeGlobale() || u.aPermission(GERER_SINISTRES))) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Ce compte ne peut pas suivre les sinistres.");
        }
        var ligne = visible(id);
        jdbc.sql("SELECT id FROM souscription.sinistre WHERE id = :id FOR UPDATE").param("id", id).query(UUID.class).single();
        var actuel = StatutSinistre.valueOf(jdbc.sql("SELECT statut FROM souscription.sinistre WHERE id = :id").param("id", id)
                .query(String.class).single());
        var message = d.message() == null || d.message().isBlank() ? null : d.message().strip();
        if (d.statut() == StatutSinistre.ENVOYEE) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Statut invalide.", "statut", "EN_COURS ou CLOS");
        }
        if (actuel == StatutSinistre.CLOS) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Ce sinistre est clos.", "statut", "sinistre déjà clos");
        }
        if (actuel == d.statut() && message == null) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Rien à enregistrer.", "message", "écrivez un message ou changez le statut");
        }
        var i = clients.identite(u.compteId());
        var auteur = (i.prenom() + " " + i.nom()).strip();
        var maintenant = DevisJdbc.utc(horloge.maintenant());
        jdbc.sql("""
                INSERT INTO souscription.sinistre_suivi (id, sinistre_id, statut, message, auteur_id, auteur, cree_le)
                VALUES (:id, :s, :statut, :message, :auteurId, :auteur, :m)""")
                .param("id", UUID.randomUUID()).param("s", id).param("statut", d.statut().name()).param("message", message)
                .param("auteurId", u.compteId()).param("auteur", auteur.isEmpty() ? "Gestionnaire" : auteur).param("m", maintenant).update();
        jdbc.sql("UPDATE souscription.sinistre SET statut = :statut WHERE id = :id").param("statut", d.statut().name()).param("id", id).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.SINISTRE_SUIVI").parActeur(u.compteId(), u.operateurId())
                .surCible("sinistre", id.toString()).avecDetails(Map.of("statut", d.statut().name(), "avant", actuel.name())));
        return sinistre(visible(ligne.id()));
    }

    @Transactional
    void ajouterPhoto(UUID id, byte[] contenu, String typeContenu) {
        var client = devis.client().compteId();
        var sinistre = trouver(id, client);
        var format = typeContenu == null ? "" : typeContenu.split(";")[0].strip().toLowerCase(Locale.ROOT);
        if (!FORMATS_PHOTO.contains(format) || !ServicePieces.signatureConforme(format, contenu)) {
            throw new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE, "Formats acceptés : photo JPEG ou PNG.");
        }
        if (contenu.length > ServicePieces.TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "La photo ne doit pas dépasser 5 Mo.");
        }
        // Verrou sur la déclaration : deux envois simultanés ne dépassent pas la limite.
        jdbc.sql("SELECT id FROM souscription.sinistre WHERE id = :id FOR UPDATE").param("id", id).query(UUID.class).single();
        var nombre = jdbc.sql("SELECT count(*) FROM souscription.sinistre_photo WHERE sinistre_id = :id").param("id", id)
                .query(Integer.class).single();
        if (nombre >= PHOTOS_MAX) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "6 photos au plus par déclaration.", "photos", "6 au plus");
        }
        var photo = UUID.randomUUID();
        var cle = "sinistres/" + sinistre.id() + "/" + photo;
        stockage.deposer(cle, contenu, format);
        jdbc.sql("""
                INSERT INTO souscription.sinistre_photo (id, sinistre_id, cle_stockage, type_contenu, taille, depose_le)
                VALUES (:id, :s, :c, :f, :n, :m)""").param("id", photo).param("s", id).param("c", cle).param("f", format)
                .param("n", contenu.length).param("m", DevisJdbc.utc(horloge.maintenant())).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.SINISTRE_PHOTO_AJOUTEE").parActeur(client, null)
                .surCible("sinistre", id.toString()).avecDetails(Map.of("taille", contenu.length)));
    }

    /** Déclaration du client (photos, réponse à la déclaration). */
    private Sinistre trouver(UUID id, UUID client) {
        return jdbc.sql(SELECT + " WHERE s.id = :id AND s.client_id = :client").param("id", id).param("client", client)
                .query(this::ligne).optional().map(this::sinistre)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Sinistre introuvable."));
    }

    /** Ligne visible par le compte, sinon 404 (on ne révèle pas l'existence d'un sinistre d'autrui). */
    private Ligne visible(UUID id) {
        var params = new HashMap<String, Object>();
        var where = new ArrayList<String>();
        portee(utilisateurs.exiger(), where, params);
        where.add("s.id = :id");
        params.put("id", id);
        return jdbc.sql(SELECT + " WHERE " + String.join(" AND ", where)).params(params).query(this::ligne).optional()
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Sinistre introuvable."));
    }

    private static void portee(Utilisateur u, List<String> where, Map<String, Object> params) {
        if (u.profils().contains(ServiceDevis.PROFIL_CLIENT)) {
            where.add("s.client_id = :client");
            params.put("client", u.compteId());
        } else if (u.porteeGlobale()) {
            // tous les sinistres
        } else if (u.aPermission(GERER_SINISTRES) && u.operateurId() != null) {
            where.add("d.operateur_id = :operateur");
            params.put("operateur", u.operateurId());
        } else {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Ce compte ne peut pas consulter les sinistres.");
        }
    }

    private static final String FROM = """
             FROM souscription.sinistre s
            JOIN souscription.contrat c ON c.id = s.contrat_id
            JOIN souscription.devis d ON d.id = c.devis_id""";

    private static final String SELECT = """
            SELECT s.*, c.numero AS contrat_numero, d.compagnie_code, d.compagnie_nom, d.vehicule ->> 'immatriculation' AS immatriculation""" + FROM;

    /** Ligne lue en base ; les photos, le suivi et l'assuré sont ajoutés ensuite. */
    private record Ligne(UUID id, UUID clientId, Sinistre partiel) {}

    private Ligne ligne(ResultSet rs, int n) throws SQLException {
        var conducteur = rs.getString("conducteur");
        var tiers = rs.getString("tiers");
        var partiel = new Sinistre(rs.getObject("id", UUID.class), rs.getString("numero"), StatutSinistre.valueOf(rs.getString("statut")),
                new ContratSinistre(rs.getObject("contrat_id", UUID.class), rs.getString("contrat_numero"),
                        new Compagnie(rs.getString("compagnie_code"), rs.getString("compagnie_nom")), rs.getString("immatriculation")),
                null, TypeSinistre.valueOf(rs.getString("type")), rs.getObject("date_sinistre", LocalDate.class), rs.getString("heure_sinistre"),
                rs.getString("lieu"),
                rs.getObject("latitude") == null ? null : new Position(rs.getDouble("latitude"), rs.getDouble("longitude")),
                conducteur == null ? null : json.readValue(conducteur, Conducteur.class),
                tiers == null ? null : json.readValue(tiers, Tiers.class),
                rs.getBoolean("blesses"), Constat.valueOf(rs.getString("constat")),
                json.readValue(rs.getString("temoins"), new TypeReference<List<Temoin>>() {}),
                json.readValue(rs.getString("zones"), new TypeReference<List<ZoneDegat>>() {}),
                rs.getString("circonstances"), List.of(), List.of(), rs.getObject("declare_le", OffsetDateTime.class).toInstant());
        return new Ligne(partiel.id(), rs.getObject("client_id", UUID.class), partiel);
    }

    private Sinistre sinistre(Ligne l) {
        var s = l.partiel();
        var photos = jdbc.sql("SELECT id FROM souscription.sinistre_photo WHERE sinistre_id = :s ORDER BY depose_le, id")
                .param("s", s.id()).query((rs, n) -> new PhotoSinistre(rs.getObject("id", UUID.class))).list();
        var suivi = jdbc.sql("SELECT statut, message, auteur, cree_le FROM souscription.sinistre_suivi WHERE sinistre_id = :s ORDER BY cree_le, id")
                .param("s", s.id()).query((rs, n) -> new Suivi(StatutSinistre.valueOf(rs.getString("statut")), rs.getString("message"),
                        rs.getString("auteur"), rs.getObject("cree_le", OffsetDateTime.class).toInstant())).list();
        var i = clients.identite(l.clientId());
        return new Sinistre(s.id(), s.numero(), s.statut(), s.contrat(), new Assure(i.prenom(), i.nom(), i.telephone()), s.type(), s.date(),
                s.heure(), s.lieu(), s.position(), s.conducteur(), s.tiers(), s.blesses(), s.constat(), s.temoins(), s.zones(), s.circonstances(),
                photos, suivi, s.declareLe());
    }
}
