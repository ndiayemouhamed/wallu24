package sn.walloo.souscription.internal;

import static java.time.ZoneOffset.UTC;

import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.iam.api.CompteClientSupprime;

/**
 * Compte supprimé par son client : ses contrats sont archivés (gardés pour l'assureur et le
 * back office), ses véhicules enregistrés, codes promo non utilisés et code de parrainage effacés. Même transaction que la suppression.
 */
@Component
class ArchivageCompteSupprime {

    private final JdbcClient jdbc;
    private final ServiceCodesPromo codesPromo;

    ArchivageCompteSupprime(JdbcClient jdbc, ServiceCodesPromo codesPromo) {
        this.jdbc = jdbc;
        this.codesPromo = codesPromo;
    }

    @EventListener
    void surSuppression(CompteClientSupprime e) {
        jdbc.sql("UPDATE souscription.contrat SET archive_le = :le WHERE client_id = :c AND archive_le IS NULL")
                .param("le", e.le().atOffset(UTC)).param("c", e.compteId()).update();
        jdbc.sql("DELETE FROM souscription.objet WHERE client_id = :c").param("c", e.compteId()).update();
        codesPromo.oublierClient(e.compteId());
    }
}
