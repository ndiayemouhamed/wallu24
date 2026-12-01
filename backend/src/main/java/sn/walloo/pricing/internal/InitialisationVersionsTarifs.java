package sn.walloo.pricing.internal;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.pricing.internal.VersionsTarifsJdbc.Statut;

/**
 * Au démarrage, après le chargement des barèmes et des frais : chaque compagnie tarifée sans
 * version reçoit une version 1 publiée, faite de son barème RC et de ses frais actuels et des
 * règles communes du fichier (BO-T3). Les primes ne changent donc pas.
 */
@Component
@Order(10)
class InitialisationVersionsTarifs implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(InitialisationVersionsTarifs.class);
    private static final long CLE_VERROU = 0x57414C4C4F4F0010L;

    private final VersionsTarifsJdbc versions;
    private final JdbcClient jdbc;
    private final LecteurReglesGaranties regles;
    private final Horloge horloge;
    private final JournalAudit journal;

    InitialisationVersionsTarifs(VersionsTarifsJdbc versions, JdbcClient jdbc, ChargeurJsonc chargeur, Horloge horloge,
                                 JournalAudit journal) {
        this.versions = versions;
        this.jdbc = jdbc;
        this.regles = new LecteurReglesGaranties(chargeur);
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var reglesCommunes = regles.noeuds();
        for (var compagnie : versions.compagniesTarifees()) {
            if (!versions.versions(compagnie).isEmpty()) {
                continue;
            }
            var contenu = new ContenuTarif(ContenuTarif.enPlages(versions.lignesRc(compagnie)), reglesCommunes, versions.frais(compagnie));
            var id = versions.inserer(compagnie, Statut.PUBLIEE, "Reprise des tarifs de démonstration", contenu, null, horloge.maintenant());
            LOG.info("Tarifs de {} : version 1 publiée ({} plages RC, {} frais)", compagnie, contenu.rc().size(), contenu.frais().size());
            journal.enregistrer(EvenementAudit.succes("PRICING.VERSION_PUBLIEE").surCible("version_tarif", id.toString())
                    .avecDetails(Map.of("compagnie", compagnie, "numero", 1, "origine", "reprise")));
        }
    }
}
