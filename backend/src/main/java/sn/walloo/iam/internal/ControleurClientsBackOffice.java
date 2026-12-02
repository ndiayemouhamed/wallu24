package sn.walloo.iam.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.Comptes;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;

/**
 * Clients de l'application, vus du back office (BO-T9). Les clients s'inscrivent eux-mêmes et ne
 * sont rattachés à aucun opérateur : liste, fiche et blocage sont réservés à la plateforme.
 * Un client bloqué ne peut plus se connecter, et ses sessions ouvertes sont fermées : ses jetons
 * d'accès sont refusés dès la requête suivante (le compte doit être actif).
 */
@RestController
class ControleurClientsBackOffice {

    record ClientResume(UUID id, String telephone, String prenom, String nom, String statut, Instant inscritLe) {}

    record Blocage(Instant le, String motif, String par) {}

    record ClientFiche(UUID id, String telephone, String civilite, String prenom, String nom, String email, String type,
                       String statut, Instant inscritLe, Blocage blocage, int sessionsOuvertes) {}

    record PageClients(List<ClientResume> contenu, int page, int taille, long totalElements, int totalPages) {}

    record BlocageSaisie(@NotBlank @Size(min = 3, max = 500) String motif) {}

    private final JdbcClient jdbc;
    private final UtilisateurCourant utilisateurs;
    private final ServiceAdministrationComptes comptesAdmin;
    private final Comptes comptes;
    private final Horloge horloge;
    private final JournalAudit journal;

    ControleurClientsBackOffice(JdbcClient jdbc, UtilisateurCourant utilisateurs, ServiceAdministrationComptes comptesAdmin,
                                Comptes comptes, Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.utilisateurs = utilisateurs;
        this.comptesAdmin = comptesAdmin;
        this.comptes = comptes;
        this.horloge = horloge;
        this.journal = journal;
    }

    private static final String DE = """
            FROM iam.account a JOIN iam.account_profile p ON p.account_id = a.id AND p.profile_code = 'CLIENT'
            LEFT JOIN iam.client c ON c.account_id = a.id
            """;

    @GetMapping("/clients")
    @Transactional(readOnly = true)
    PageClients lister(@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer taille,
                       @RequestParam(required = false) String q, @RequestParam(required = false) String statut) {
        exigerPlateforme();
        var p = page == null ? 0 : page;
        var t = taille == null ? 20 : taille;
        if (p < 0 || t < 1 || t > 100) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Pagination invalide.", p < 0 ? "page" : "taille",
                    p < 0 ? "doit être positif ou nul" : "entre 1 et 100");
        }
        var where = new StringBuilder(" WHERE true");
        var params = new HashMap<String, Object>();
        if (statut != null && !statut.isBlank()) {
            if (!List.of("ACTIF", "INACTIF", "SUPPRIME").contains(statut)) {
                throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Statut inconnu.", "statut", "ACTIF, INACTIF ou SUPPRIME");
            }
            where.append(" AND a.statut = :s");
            params.put("s", statut);
        }
        if (q != null && !q.isBlank()) {
            var chiffres = q.replaceAll("[^0-9]", "");
            where.append(" AND (lower(c.nom) LIKE :q OR lower(c.prenom) LIKE :q").append(chiffres.length() >= 4 ? " OR coalesce(a.telephone, a.telephone_archive) LIKE :tel" : "").append(")");
            params.put("q", "%" + q.strip().toLowerCase().replace("%", "").replace("_", "") + "%");
            if (chiffres.length() >= 4) {
                params.put("tel", "%" + chiffres + "%");
            }
        }
        var total = jdbc.sql("SELECT count(*) " + DE + where).params(params).query(Long.class).single();
        params.put("limite", t);
        params.put("decalage", (long) p * t);
        var contenu = jdbc.sql("SELECT a.id, coalesce(a.telephone, a.telephone_archive) AS telephone, c.prenom, c.nom, a.statut, coalesce(c.cree_le, a.cree_le) AS inscrit " + DE + where
                + " ORDER BY coalesce(c.cree_le, a.cree_le) DESC LIMIT :limite OFFSET :decalage").params(params)
                .query((rs, n) -> new ClientResume(rs.getObject("id", UUID.class), rs.getString("telephone"), rs.getString("prenom"),
                        rs.getString("nom"), rs.getString("statut"), rs.getObject("inscrit", OffsetDateTime.class).toInstant())).list();
        return new PageClients(contenu, p, t, total, (int) ((total + t - 1) / t));
    }

    @GetMapping("/clients/{id}")
    @Transactional(readOnly = true)
    ClientFiche lire(@PathVariable UUID id) {
        exigerPlateforme();
        return fiche(id);
    }

    @PutMapping("/clients/{id}/blocage")
    @Transactional
    ClientFiche bloquer(@PathVariable UUID id, @Valid @RequestBody BlocageSaisie saisie) {
        var u = exigerPlateforme();
        fiche(id);
        jdbc.sql("""
                UPDATE iam.account SET statut = 'INACTIF', desactive_le = :m, desactive_par = :a, motif_desactivation = :motif, modifie_le = :m
                WHERE id = :id AND statut <> 'SUPPRIME'
                """).param("m", ServiceAdministrationComptes.utc(horloge.maintenant())).param("a", u.compteId())
                .param("motif", saisie.motif().strip()).param("id", id).update();
        var sessions = comptesAdmin.revoquerSessions(id);
        journal.enregistrer(EvenementAudit.succes("IAM.CLIENT_BLOQUE").parActeur(u.compteId(), null).surCible("compte", id.toString())
                .avecDetails(Map.of("motif", saisie.motif().strip(), "sessionsFermees", sessions)));
        return fiche(id);
    }

    @DeleteMapping("/clients/{id}/blocage")
    @Transactional
    ResponseEntity<ClientFiche> debloquer(@PathVariable UUID id) {
        var u = exigerPlateforme();
        fiche(id);
        jdbc.sql("""
                UPDATE iam.account SET statut = 'ACTIF', desactive_le = NULL, desactive_par = NULL, motif_desactivation = NULL,
                       echecs_consecutifs = 0, bloque_jusqu_a = NULL, modifie_le = :m WHERE id = :id AND statut <> 'SUPPRIME'
                """).param("m", ServiceAdministrationComptes.utc(horloge.maintenant())).param("id", id).update();
        journal.enregistrer(EvenementAudit.succes("IAM.CLIENT_DEBLOQUE").parActeur(u.compteId(), null).surCible("compte", id.toString()));
        return ResponseEntity.ok(fiche(id));
    }

    private ClientFiche fiche(UUID id) {
        return jdbc.sql("""
                SELECT a.id, coalesce(a.telephone, a.telephone_archive) AS telephone, c.civilite, c.prenom, c.nom, c.email, c.type, a.statut, coalesce(c.cree_le, a.cree_le) AS inscrit,
                       a.desactive_le, a.desactive_par, a.motif_desactivation,
                       (SELECT count(*) FROM iam.refresh_token t WHERE t.account_id = a.id AND t.revoque_le IS NULL AND t.expire_le > now()) AS sessions
                """ + DE + " WHERE a.id = :id").param("id", id).query((rs, n) -> {
                    var le = rs.getObject("desactive_le", OffsetDateTime.class);
                    var blocage = "INACTIF".equals(rs.getString("statut")) && le != null
                            ? new Blocage(le.toInstant(), rs.getString("motif_desactivation"),
                                    comptes.nom(rs.getObject("desactive_par", UUID.class)).orElse(null)) : null;
                    return new ClientFiche(rs.getObject("id", UUID.class), rs.getString("telephone"), rs.getString("civilite"),
                            rs.getString("prenom"), rs.getString("nom"), rs.getString("email"), rs.getString("type"), rs.getString("statut"),
                            rs.getObject("inscrit", OffsetDateTime.class).toInstant(), blocage, rs.getInt("sessions"));
                }).optional().orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Client introuvable."));
    }

    private Utilisateur exigerPlateforme() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale()) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Les clients de l'application sont gérés par la plateforme.");
        }
        return u;
    }
}
