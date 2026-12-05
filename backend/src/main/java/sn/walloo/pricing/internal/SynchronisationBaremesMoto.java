package sn.walloo.pricing.internal;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;

/**
 * Au démarrage : lit et contrôle les barèmes RC moto (catégorie 5) et les charge dans
 * {@code pricing.tarif_rc_moto} <strong>la première fois seulement</strong>. Ensuite, comme le barème
 * Auto, ils se gèrent par les versions de tarif du back office : un fichier modifié est seulement signalé.
 */
@Component
@Order(2)
class SynchronisationBaremesMoto implements ApplicationRunner {

    static final String NOM_REFERENTIEL = "tarif_rc_moto";
    static final String ACTION_AUDIT = "PRICING.BAREMES_RC_MOTO_CHARGES";
    private static final long CLE_VERROU = 0x57414C4C4F4F0011L;

    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationBaremesMoto.class);

    private final LecteurBaremesMoto lecteur;
    private final JdbcClient jdbc;
    private final TransactionTemplate transaction;
    private final Horloge horloge;
    private final JournalAudit journal;

    SynchronisationBaremesMoto(ChargeurJsonc chargeur, JdbcClient jdbc, TransactionTemplate transaction, Horloge horloge,
                               JournalAudit journal) {
        this.lecteur = new LecteurBaremesMoto(chargeur);
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Override
    public void run(ApplicationArguments args) {
        var lignes = lecteur.lire();
        var contenu = new StringBuilder();
        lignes.forEach(l -> contenu.append(l).append('\n'));
        var empreinte = SynchronisationBaremes.empreinte(contenu.toString());
        if (Boolean.TRUE.equals(transaction.execute(s -> charger(lignes, empreinte, horloge.maintenant())))) {
            LOG.info("Barèmes RC moto chargés : {} tranches", lignes.size());
            journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT)
                    .avecDetails(Map.of("lignes", lignes.size(), "empreinte", empreinte)));
        }
    }

    private boolean charger(List<LecteurBaremesMoto.Ligne> lignes, String empreinte, Instant maintenant) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var actuelle = jdbc.sql("SELECT empreinte FROM pricing.referentiel WHERE nom = :n")
                .param("n", NOM_REFERENTIEL).query(String.class).optional();
        if (actuelle.isPresent()) {
            if (!actuelle.get().equals(empreinte)) {
                LOG.warn("docs/tarification (barèmes RC moto) diffère du premier chargement : ignoré, les versions du back office font foi.");
            }
            return false;
        }
        jdbc.sql("DELETE FROM pricing.tarif_rc_moto").update();
        for (var l : lignes) {
            jdbc.sql("""
                    INSERT INTO pricing.tarif_rc_moto (compagnie, engin, cylindree_min, cylindree_max, montant_fcfa, source)
                    VALUES (:c, :e, :min, :max, :m, :s)
                    """).param("c", l.compagnie()).param("e", l.engin().name()).param("min", l.cylindreeMin())
                    .param("max", l.cylindreeMax()).param("m", l.montant()).param("s", l.source()).update();
        }
        jdbc.sql("""
                INSERT INTO pricing.referentiel (nom, empreinte, charge_le) VALUES (:n, :e, :m)
                ON CONFLICT (nom) DO UPDATE SET empreinte = EXCLUDED.empreinte, charge_le = EXCLUDED.charge_le
                """).param("n", NOM_REFERENTIEL).param("e", empreinte).param("m", maintenant.atOffset(ZoneOffset.UTC)).update();
        return true;
    }
}
