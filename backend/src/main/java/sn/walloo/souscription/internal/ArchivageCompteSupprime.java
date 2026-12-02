package sn.walloo.souscription.internal;

import static java.time.ZoneOffset.UTC;

import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.iam.api.CompteClientSupprime;

/**
 * Compte supprimé par son client : ses contrats sont archivés (gardés pour l'assureur et le
 * back office), ses véhicules enregistrés effacés. Même transaction que la suppression.
 */
@Component
class ArchivageCompteSupprime {

    private final JdbcClient jdbc;

    ArchivageCompteSupprime(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener
    void surSuppression(CompteClientSupprime e) {
        jdbc.sql("UPDATE souscription.contrat SET archive_le = :le WHERE client_id = :c AND archive_le IS NULL")
                .param("le", e.le().atOffset(UTC)).param("c", e.compteId()).update();
        jdbc.sql("DELETE FROM souscription.objet WHERE client_id = :c").param("c", e.compteId()).update();
    }
}
