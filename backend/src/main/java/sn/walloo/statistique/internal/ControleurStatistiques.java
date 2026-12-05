package sn.walloo.statistique.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

/**
 * Statistiques du back office, réservées à la plateforme ({@code ADMIN_PLATEFORME}) :
 *
 * <ul>
 *   <li>{@code GET /statistiques} : clients inscrits, nouveaux et actifs, appareils, entonnoir de
 *       souscription et écrans les plus vus, sur une période (jours de Dakar) ;</li>
 *   <li>{@code GET /statistiques/connexions} : journal des connexions (réussies, refusées,
 *       blocages, déconnexions), avec répartition par heure.</li>
 * </ul>
 *
 * <p>Un client actif est un client qui a ouvert une session ou renouvelé son jeton dans la période
 * (chaque ouverture de l'application renouvelle le jeton).
 */
@RestController
class ControleurStatistiques {

    static final int JOURS_MAX = 366;
    static final int ECRANS_MAX = 15;

    /** Étapes de l'entonnoir, dans l'ordre du parcours de souscription de l'application. */
    static final List<String> ETAPES = List.of("simulation_commencee", "vehicule_renseigne", "simulation_lancee", "offre_choisie",
            "devis_cree", "pieces_deposees", "paiement_lance", "paiement_reussi");

    static final List<String> ACTIONS_CONNEXION = List.of("IAM.CONNEXION", "IAM.DECONNEXION", "IAM.COMPTE_BLOQUE",
            "IAM.REFRESH_TOKEN_REUTILISE");

    /**
     * @param actifs    clients connectés dans la période
     * @param visiteurs appareils qui ont utilisé l'application sans jamais se connecter dans la période
     */
    record Utilisateurs(long inscrits, long nouveaux, long actifs, long visiteurs, long appareils, long sessions) {}

    record Jour(LocalDate jour, long nouveaux, long actifs, long visiteurs, long appareils) {}

    record Etape(String etape, long sessions) {}

    record Ecran(String ecran, long vues, long appareils) {}

    record Statistiques(LocalDate du, LocalDate au, Utilisateurs utilisateurs, List<Jour> parJour,
                        List<Etape> entonnoir, List<Ecran> ecrans, Map<String, Long> parPlateforme) {}

    record CompteConnecte(UUID id, String login, String telephone, boolean client) {}

    record Connexion(Instant le, String action, String resultat, String canal, String raison, String adresseIp,
                     String appareil, String navigateur, CompteConnecte compte) {}

    record Heure(int heure, long reussies, long echouees) {}

    record SyntheseConnexions(long reussies, long echouees, long blocages, long comptes, List<Heure> parHeure) {}

    record PageConnexions(int page, int taille, long totalElements, int totalPages, List<Connexion> contenu,
                          SyntheseConnexions synthese) {}

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final Horloge horloge;

    ControleurStatistiques(JdbcClient jdbc, UtilisateurCourant utilisateurs, Horloge horloge) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.horloge = horloge;
    }

    @GetMapping("/statistiques")
    @Transactional(readOnly = true)
    Statistiques statistiques(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate du,
                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate au) {
        exigerPlateforme();
        var p = periode(du, au);
        var params = p.params();

        var inscrits = jdbc.sql("SELECT count(*) FROM iam.account a WHERE " + CLIENT).query(Long.class).single();
        var nouveaux = jdbc.sql("SELECT count(*) FROM iam.account a WHERE " + CLIENT + " AND a.cree_le >= :du AND a.cree_le < :au")
                .params(params).query(Long.class).single();
        var actifs = jdbc.sql("SELECT count(DISTINCT t.account_id) FROM iam.refresh_token t JOIN iam.account a ON a.id = t.account_id WHERE "
                + CLIENT + " AND t.emis_le >= :du AND t.emis_le < :au").params(params).query(Long.class).single();
        var usage = jdbc.sql("""
                SELECT count(DISTINCT appareil_id), count(DISTINCT session_id) FROM statistique.evenement
                WHERE survenu_le >= :du AND survenu_le < :au""").params(params)
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2)}).single();
        var visiteurs = jdbc.sql("""
                SELECT count(*) FROM (SELECT appareil_id FROM statistique.evenement
                WHERE survenu_le >= :du AND survenu_le < :au GROUP BY appareil_id HAVING bool_and(compte_id IS NULL)) v""")
                .params(params).query(Long.class).single();

        var parJour = jdbc.sql("""
                WITH jours AS (SELECT generate_series(CAST(:jdu AS date), CAST(:jau AS date), interval '1 day')::date AS jour)
                SELECT j.jour,
                       (SELECT count(*) FROM iam.account a WHERE %1$s AND (a.cree_le AT TIME ZONE :fuseau)::date = j.jour) AS nouveaux,
                       (SELECT count(DISTINCT t.account_id) FROM iam.refresh_token t JOIN iam.account a ON a.id = t.account_id
                         WHERE %1$s AND (t.emis_le AT TIME ZONE :fuseau)::date = j.jour) AS actifs,
                       (SELECT count(*) FROM (SELECT e.appareil_id FROM statistique.evenement e
                         WHERE (e.survenu_le AT TIME ZONE :fuseau)::date = j.jour
                         GROUP BY e.appareil_id HAVING bool_and(e.compte_id IS NULL)) v) AS visiteurs,
                       (SELECT count(DISTINCT e.appareil_id) FROM statistique.evenement e
                         WHERE (e.survenu_le AT TIME ZONE :fuseau)::date = j.jour) AS appareils
                FROM jours j ORDER BY j.jour""".formatted(CLIENT)).params(params)
                .query((rs, n) -> new Jour(rs.getObject(1, LocalDate.class), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5))).list();

        var parEtape = new HashMap<String, Long>();
        jdbc.sql("""
                SELECT nom, count(DISTINCT session_id) FROM statistique.evenement
                WHERE survenu_le >= :du AND survenu_le < :au AND nom IN (:etapes) GROUP BY nom""")
                .params(params).param("etapes", ETAPES)
                .query((rs, n) -> parEtape.put(rs.getString(1), rs.getLong(2))).list();
        var entonnoir = ETAPES.stream().map(e -> new Etape(e, parEtape.getOrDefault(e, 0L))).toList();

        var ecrans = jdbc.sql("""
                SELECT ecran, count(*), count(DISTINCT appareil_id) FROM statistique.evenement
                WHERE survenu_le >= :du AND survenu_le < :au AND nom = 'ecran_vu' AND ecran IS NOT NULL
                GROUP BY ecran ORDER BY 2 DESC, 1 LIMIT :max""").params(params).param("max", ECRANS_MAX)
                .query((rs, n) -> new Ecran(rs.getString(1), rs.getLong(2), rs.getLong(3))).list();

        var parPlateforme = new java.util.TreeMap<String, Long>();
        jdbc.sql("""
                SELECT plateforme, count(DISTINCT appareil_id) FROM statistique.evenement
                WHERE survenu_le >= :du AND survenu_le < :au GROUP BY plateforme""").params(params)
                .query((rs, n) -> parPlateforme.put(rs.getString(1), rs.getLong(2))).list();

        return new Statistiques(p.du(), p.au(), new Utilisateurs(inscrits, nouveaux, actifs, visiteurs, usage[0], usage[1]), parJour,
                entonnoir, ecrans, parPlateforme);
    }

    @GetMapping("/statistiques/connexions")
    @Transactional(readOnly = true)
    PageConnexions connexions(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate du,
                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate au,
                              @RequestParam(required = false) String resultat,
                              @RequestParam(required = false) String q,
                              @RequestParam(required = false) Integer page,
                              @RequestParam(required = false) Integer taille) {
        exigerPlateforme();
        var pg = page == null ? 0 : page;
        var t = taille == null ? 50 : taille;
        if (pg < 0 || t < 1 || t > 200) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.",
                    pg < 0 ? "page" : "taille", pg < 0 ? "doit être positif ou nul" : "entre 1 et 200");
        }
        if (resultat != null && !resultat.equals("SUCCES") && !resultat.equals("ECHEC")) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Filtre invalide.", "resultat", "SUCCES ou ECHEC");
        }
        var p = periode(du, au);
        var params = p.params();
        params.put("actions", ACTIONS_CONNEXION);

        var where = new ArrayList<String>(List.of("e.action IN (:actions)", "e.survenu_le >= :du", "e.survenu_le < :au"));
        var synthese = synthese(String.join(" AND ", where), params);
        if (resultat != null) {
            where.add("e.resultat = :resultat");
            params.put("resultat", resultat);
        }
        var recherche = q == null ? "" : q.strip();
        if (recherche.length() >= 2) {
            where.add("(a.login ILIKE :q OR a.telephone LIKE :q OR e.adresse_ip LIKE :q)");
            params.put("q", "%" + recherche.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
        }
        var clause = " WHERE " + String.join(" AND ", where);
        var total = jdbc.sql("SELECT count(*)" + FROM_CONNEXIONS + clause).params(params).query(Long.class).single();
        params.put("limite", t);
        params.put("decalage", (long) pg * t);
        var contenu = jdbc.sql("""
                SELECT e.survenu_le, e.action, e.resultat, e.details->>'canal', e.details->>'raison', e.adresse_ip,
                       e.details->>'appareil', e.details->>'navigateur', a.id, a.login, a.telephone,
                       EXISTS (SELECT 1 FROM iam.account_profile ap WHERE ap.account_id = a.id AND ap.profile_code = 'CLIENT')
                """ + FROM_CONNEXIONS + clause + " ORDER BY e.survenu_le DESC, e.id LIMIT :limite OFFSET :decalage")
                .params(params)
                .query((rs, n) -> new Connexion(rs.getObject(1, OffsetDateTime.class).toInstant(), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8),
                        rs.getObject(9, UUID.class) == null ? null
                                : new CompteConnecte(rs.getObject(9, UUID.class), rs.getString(10), rs.getString(11), rs.getBoolean(12))))
                .list();
        return new PageConnexions(pg, t, total, (int) ((total + t - 1) / t), contenu, synthese);
    }

    private SyntheseConnexions synthese(String clause, HashMap<String, Object> params) {
        var totaux = jdbc.sql("""
                SELECT count(*) FILTER (WHERE e.action = 'IAM.CONNEXION' AND e.resultat = 'SUCCES'),
                       count(*) FILTER (WHERE e.action = 'IAM.CONNEXION' AND e.resultat = 'ECHEC'),
                       count(*) FILTER (WHERE e.action = 'IAM.COMPTE_BLOQUE'),
                       count(DISTINCT e.acteur_compte_id) FILTER (WHERE e.action = 'IAM.CONNEXION' AND e.resultat = 'SUCCES')
                FROM common.audit_event e WHERE""" + " " + clause).params(params)
                .query((rs, n) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)}).single();
        var heures = new long[24][2];
        jdbc.sql("""
                SELECT extract(hour FROM e.survenu_le AT TIME ZONE :fuseau)::int, e.resultat, count(*)
                FROM common.audit_event e WHERE e.action = 'IAM.CONNEXION' AND""" + " " + clause + " GROUP BY 1, 2")
                .params(params)
                .query((rs, n) -> heures[rs.getInt(1)][rs.getString(2).equals("SUCCES") ? 0 : 1] = rs.getLong(3)).list();
        var parHeure = new ArrayList<Heure>();
        for (int h = 0; h < 24; h++) {
            parHeure.add(new Heure(h, heures[h][0], heures[h][1]));
        }
        return new SyntheseConnexions(totaux[0], totaux[1], totaux[2], totaux[3], parHeure);
    }

    private static final String CLIENT =
            "EXISTS (SELECT 1 FROM iam.account_profile ap WHERE ap.account_id = a.id AND ap.profile_code = 'CLIENT')";

    private static final String FROM_CONNEXIONS =
            " FROM common.audit_event e LEFT JOIN iam.account a ON a.id = e.acteur_compte_id";

    private void exigerPlateforme() {
        if (!utilisateurs.exiger().porteeGlobale()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Les statistiques sont réservées à la plateforme.");
        }
    }

    private record Periode(LocalDate du, LocalDate au, HashMap<String, Object> params) {}

    /** Jours de Dakar inclus ; par défaut les 30 derniers jours ; un an au plus. */
    private Periode periode(LocalDate du, LocalDate au) {
        var fin = au == null ? horloge.aujourdhui() : au;
        var debut = du == null ? fin.minusDays(29) : du;
        if (fin.isBefore(debut) || ChronoUnit.DAYS.between(debut, fin) >= JOURS_MAX) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Période invalide.", "du", "période d'un jour à un an");
        }
        var params = new HashMap<String, Object>();
        params.put("du", debut.atStartOfDay(horloge.fuseau()).toOffsetDateTime());
        params.put("au", fin.plusDays(1).atStartOfDay(horloge.fuseau()).toOffsetDateTime());
        params.put("jdu", debut);
        params.put("jau", fin);
        params.put("fuseau", horloge.fuseau().getId());
        return new Periode(debut, fin, params);
    }
}
