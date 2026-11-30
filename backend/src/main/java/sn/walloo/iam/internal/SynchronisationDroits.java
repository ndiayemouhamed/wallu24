package sn.walloo.iam.internal;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;

/**
 * Au démarrage : lit {@code docs/rbac/}, applique {@link CorrectionsDroits}, contrôle l'intégrité,
 * puis aligne la base. Toute anomalie fait échouer le démarrage : on ne sert jamais de droits
 * incohérents. Un changement effectif est tracé dans le journal d'audit.
 */
@Component
@Order(0)
class SynchronisationDroits implements ApplicationRunner {

    static final String ACTION_AUDIT = "IAM.REFERENTIEL_DROITS_SYNCHRONISE";

    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationDroits.class);

    private final LecteurReferentielDroits lecteur;
    private final EcritureDroitsJdbc ecriture;
    private final JournalAudit journal;

    SynchronisationDroits(ChargeurJsonc chargeur, EcritureDroitsJdbc ecriture, JournalAudit journal) {
        this.lecteur = new LecteurReferentielDroits(chargeur);
        this.ecriture = ecriture;
        this.journal = journal;
    }

    @Override
    public void run(ApplicationArguments args) {
        var ref = referentielCorrige(lecteur);
        var bilan = ecriture.synchroniser(ref);
        LOG.info("Référentiel des droits : {} profils, {} rôles, {} permissions ({} écritures, {} suppressions)",
                ref.profils().size(), ref.roles().size(), ref.permissions().size(), bilan.ecritures(), bilan.suppressions());
        if (bilan.aChange()) {
            journal.enregistrer(EvenementAudit.succes(ACTION_AUDIT).avecDetails(Map.of(
                    "profils", ref.profils().size(),
                    "roles", ref.roles().size(),
                    "permissions", ref.permissions().size(),
                    "ecritures", bilan.ecritures(),
                    "suppressions", bilan.suppressions())));
        }
    }

    /** Lecture + corrections + contrôle ; lève une exception listant toutes les anomalies. */
    static ReferentielDroits referentielCorrige(LecteurReferentielDroits lecteur) {
        var ref = CorrectionsDroits.appliquer(lecteur.lire());
        var anomalies = ControleIntegriteDroits.anomalies(ref);
        if (!anomalies.isEmpty()) {
            throw new IllegalStateException("Référentiel des droits incohérent après corrections ("
                    + anomalies.size() + " anomalie(s)) :\n - " + String.join("\n - ", anomalies));
        }
        return ref;
    }
}
