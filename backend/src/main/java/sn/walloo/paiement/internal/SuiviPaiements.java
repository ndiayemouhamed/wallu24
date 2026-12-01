package sn.walloo.paiement.internal;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.iam.api.Comptes;
import sn.walloo.iam.api.Utilisateur;
import sn.walloo.iam.api.UtilisateurCourant;
import sn.walloo.souscription.api.Souscriptions;

/**
 * Back office (BO-T7, BO-T8) : paiements et notifications d'un contrat, annulation et remboursement.
 * Tant que les prestataires réels ne sont pas branchés (L2-T9), le remboursement est fait hors de
 * l'application puis déclaré ici (BO-D6). Lecture : comptes qui voient le contrat ; annulation et
 * déclaration : permission {@value #PERMISSION_MODIFIER} « Modifier manuellement le contrat ».
 */
@RestController
class SuiviPaiements {

    static final String PERMISSION_MODIFIER = "39m";

    record Notification(Instant recueLe, String prestataire, String reference, boolean traitee) {}

    record Remboursement(LocalDate le, String reference, long montant, String declarePar, Instant declareLe) {}

    record PaiementSuivi(UUID id, String moyen, String statut, long montant, String telephone, boolean simulateur,
                         String reference, Instant creeLe, Instant confirmeLe, Remboursement remboursement,
                         List<Notification> notifications) {}

    record RemboursementSaisie(@NotBlank @Size(max = 100) String reference, @NotNull LocalDate rembourseLe,
                               @NotNull @PositiveOrZero Long montant) {}

    record AnnulationSaisie(@NotBlank @Size(min = 3, max = 500) String motif, @Valid RemboursementSaisie remboursement) {}

    private final JdbcClient jdbc;
    private final Souscriptions souscriptions;
    private final UtilisateurCourant utilisateurs;
    private final Comptes comptes;
    private final Horloge horloge;
    private final JournalAudit journal;

    SuiviPaiements(JdbcClient jdbc, Souscriptions souscriptions, UtilisateurCourant utilisateurs, Comptes comptes,
                   Horloge horloge, JournalAudit journal) {
        this.jdbc = jdbc;
        this.souscriptions = souscriptions;
        this.utilisateurs = utilisateurs;
        this.comptes = comptes;
        this.horloge = horloge;
        this.journal = journal;
    }

    @GetMapping("/contrats/{id}/paiements")
    @Transactional(readOnly = true)
    List<PaiementSuivi> paiements(@PathVariable UUID id) {
        souscriptions.contratVisible(id);
        return jdbc.sql("""
                SELECT id, moyen, statut, montant, telephone, simulateur, reference, cree_le, confirme_le, rembourse_le,
                       rembourse_reference, rembourse_montant, rembourse_par, rembourse_declare_le
                FROM paiement.paiement WHERE contrat_id = :c ORDER BY cree_le DESC
                """).param("c", id).query((rs, n) -> {
                    var pid = rs.getObject("id", UUID.class);
                    var remb = rs.getObject("rembourse_le", LocalDate.class) == null ? null : new Remboursement(
                            rs.getObject("rembourse_le", LocalDate.class), rs.getString("rembourse_reference"), rs.getLong("rembourse_montant"),
                            comptes.nom(rs.getObject("rembourse_par", UUID.class)).orElse(null),
                            instant(rs.getObject("rembourse_declare_le", OffsetDateTime.class)));
                    return new PaiementSuivi(pid, rs.getString("moyen"), rs.getString("statut"), rs.getLong("montant"),
                            rs.getString("telephone"), rs.getBoolean("simulateur"), rs.getString("reference"),
                            instant(rs.getObject("cree_le", OffsetDateTime.class)), instant(rs.getObject("confirme_le", OffsetDateTime.class)),
                            remb, notifications(pid));
                }).list();
    }

    @PostMapping("/contrats/{id}/annulation")
    @Transactional
    ResponseEntity<Void> annuler(@PathVariable UUID id, @Valid @RequestBody AnnulationSaisie saisie) {
        var u = exigerModification();
        souscriptions.annuler(id, saisie.motif().strip(), u.compteId());
        if (saisie.remboursement() != null) {
            var confirme = jdbc.sql("SELECT id FROM paiement.paiement WHERE contrat_id = :c AND statut = 'CONFIRME'")
                    .param("c", id).query(UUID.class).optional()
                    .orElseThrow(() -> ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Aucun paiement confirmé à rembourser.",
                            "remboursement", "le contrat n'a pas été payé"));
            declarer(u, confirme, saisie.remboursement());
        }
        return ResponseEntity.noContent().build();
    }

    /** Déclare le remboursement d'un paiement : contrat annulé, ou paiement en double déjà marqué REMBOURSE (P7). */
    @PostMapping("/paiements/{id}/remboursement")
    @Transactional
    ResponseEntity<Void> rembourser(@PathVariable UUID id, @Valid @RequestBody RemboursementSaisie saisie) {
        var u = exigerModification();
        var ligne = jdbc.sql("SELECT contrat_id, statut, rembourse_le IS NOT NULL AS declare FROM paiement.paiement WHERE id = :id")
                .param("id", id).query((rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getString(2), rs.getBoolean(3)})
                .optional().orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Paiement introuvable."));
        var contrat = souscriptions.contratVisible((UUID) ligne[0]);
        var statut = (String) ligne[1];
        var aRembourser = ("CONFIRME".equals(statut) && "ANNULE".equals(contrat.statut())) || "REMBOURSE".equals(statut);
        if (!aRembourser || (Boolean) ligne[2]) {
            throw new ErreurMetier(CodeErreur.CONFLIT_VERSION, (Boolean) ligne[2] ? "Ce remboursement est déjà déclaré."
                    : "Seul le paiement d'un contrat annulé, ou un paiement en double, se rembourse.");
        }
        declarer(u, id, saisie);
        return ResponseEntity.noContent().build();
    }

    private void declarer(Utilisateur u, UUID paiement, RemboursementSaisie s) {
        var montant = jdbc.sql("SELECT montant FROM paiement.paiement WHERE id = :id").param("id", paiement).query(Long.class).single();
        if (s.montant() > montant) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "Le remboursement dépasse le montant payé.",
                    "remboursement.montant", "au plus " + montant);
        }
        if (s.rembourseLe().isAfter(horloge.aujourdhui())) {
            throw ErreurMetier.surChamp(CodeErreur.VALIDATION_ECHOUEE, "La date de remboursement est dans le futur.",
                    "remboursement.rembourseLe", "au plus " + horloge.aujourdhui());
        }
        jdbc.sql("""
                UPDATE paiement.paiement SET statut = 'REMBOURSE', rembourse_le = :le, rembourse_reference = :r,
                       rembourse_montant = :m, rembourse_par = :par, rembourse_declare_le = :maintenant
                WHERE id = :id
                """).param("id", paiement).param("le", s.rembourseLe()).param("r", s.reference().strip()).param("m", s.montant())
                .param("par", u.compteId()).param("maintenant", horloge.maintenant().atOffset(ZoneOffset.UTC)).update();
        journal.enregistrer(EvenementAudit.succes("PAIEMENT.REMBOURSEMENT_DECLARE").parActeur(u.compteId(), u.operateurId())
                .surCible("paiement", paiement.toString())
                .avecDetails(Map.of("reference", s.reference().strip(), "montant", s.montant(), "le", s.rembourseLe().toString())));
    }

    private List<Notification> notifications(UUID paiement) {
        return jdbc.sql("SELECT recue_le, prestataire, reference, traitee FROM paiement.notification WHERE paiement_id = :p ORDER BY recue_le")
                .param("p", paiement).query((rs, n) -> new Notification(instant(rs.getObject(1, OffsetDateTime.class)), rs.getString(2),
                        rs.getString(3), rs.getBoolean(4))).list();
    }

    private Utilisateur exigerModification() {
        var u = utilisateurs.exiger();
        if (!u.porteeGlobale() && !u.aPermission(PERMISSION_MODIFIER)) {
            throw new ErreurMetier(CodeErreur.ACCES_REFUSE, "Votre compte ne peut pas annuler de contrat ni déclarer de remboursement.");
        }
        return u;
    }

    private static Instant instant(OffsetDateTime t) {
        return t == null ? null : t.toInstant();
    }
}
