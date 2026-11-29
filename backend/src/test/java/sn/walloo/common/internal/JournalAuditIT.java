package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.SQLException;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.support.PostgresTestcontainer;

/** Journal d'audit en ajout seul : écriture, puis refus de toute modification (droits et triggers). */
@SpringBootTest
@Import(PostgresTestcontainer.class)
class JournalAuditIT {

    @Autowired JournalAudit journal;
    @Autowired JdbcClient jdbc;
    @Autowired DataSource dataSource;

    @Test
    void enregistreUnEvenement() {
        var compte = UUID.randomUUID();
        var id = journal.enregistrer(EvenementAudit.succes("IAM.CONNEXION")
                .parActeur(compte, null)
                .avecDetails(Map.of("canal", "mobile"))
                .survenuLe(Instant.parse("2026-11-29T10:00:00Z")));

        var ligne = jdbc.sql("SELECT action, resultat, acteur_compte_id, details->>'canal' AS canal, survenu_le "
                        + "FROM common.audit_event WHERE id = ?")
                .param(id).query().singleRow();
        assertThat(ligne).containsEntry("action", "IAM.CONNEXION")
                .containsEntry("resultat", "SUCCES")
                .containsEntry("acteur_compte_id", compte)
                .containsEntry("canal", "mobile");
    }

    @Test
    void leRoleApplicatifNePeutNiModifierNiSupprimer() throws Exception {
        journal.enregistrer(EvenementAudit.succes("IAM.CONNEXION"));
        for (var sql : new String[] {
                "UPDATE common.audit_event SET resultat = 'ECHEC'",
                "DELETE FROM common.audit_event",
                "TRUNCATE common.audit_event"}) {
            assertThat(etatSqlEnTantQue("walloo_app", sql)).as(sql).isEqualTo("42501");
        }
    }

    @Test
    void lesTriggersBloquentAussiLeProprietaire() {
        journal.enregistrer(EvenementAudit.succes("IAM.CONNEXION"));
        // La connexion de test est celle du propriétaire (superutilisateur du conteneur).
        // Spring ne recopie pas le message PostgreSQL dans le sien : on vérifie la cause racine.
        assertThatThrownBy(() -> jdbc.sql("UPDATE common.audit_event SET resultat = 'ECHEC'").update())
                .rootCause().hasMessageContaining("ajout seul");
        assertThatThrownBy(() -> jdbc.sql("DELETE FROM common.audit_event").update())
                .rootCause().hasMessageContaining("ajout seul");
        assertThatThrownBy(() -> jdbc.sql("TRUNCATE common.audit_event").update())
                .rootCause().hasMessageContaining("ajout seul");
    }

    private String etatSqlEnTantQue(String role, String sql) throws SQLException {
        try (var connexion = dataSource.getConnection(); var instruction = connexion.createStatement()) {
            instruction.execute("SET ROLE " + role);
            try {
                instruction.execute(sql);
                return "aucune erreur";
            } catch (SQLException e) {
                return e.getSQLState();
            } finally {
                instruction.execute("RESET ROLE");
            }
        }
    }
}
