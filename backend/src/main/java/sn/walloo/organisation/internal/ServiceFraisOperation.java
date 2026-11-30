package sn.walloo.organisation.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.organisation.api.FraisOperation;

/**
 * Taux des frais d'opération (P1, P27) : celui de l'opérateur, sinon le taux par défaut de la
 * plateforme ({@code walloo.frais-operation.taux-defaut}). Lecture et modification par
 * {@code /operateurs/{id}/frais-operation}, avec les droits de l'opérateur (lecture : le voir ;
 * modification : permission 48gco, ou plateforme).
 */
@Service
class ServiceFraisOperation implements FraisOperation {

    private final OrganisationJdbc jdbc;
    private final ServiceOrganisation organisation;
    private final JournalAudit journal;
    private final BigDecimal tauxDefaut;

    ServiceFraisOperation(OrganisationJdbc jdbc, ServiceOrganisation organisation, JournalAudit journal,
                          @Value("${walloo.frais-operation.taux-defaut:5.00}") BigDecimal tauxDefaut) {
        this.jdbc = jdbc;
        this.organisation = organisation;
        this.journal = journal;
        if (tauxDefaut.signum() < 0 || tauxDefaut.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new IllegalStateException("walloo.frais-operation.taux-defaut hors de [0, 100] : " + tauxDefaut);
        }
        this.tauxDefaut = tauxDefaut.setScale(2, RoundingMode.UNNECESSARY);
    }

    @Override
    @Transactional(readOnly = true)
    public BigDecimal tauxPour(UUID operateurId) {
        return operateurId == null ? tauxDefaut : jdbc.tauxFraisOperation(operateurId).orElse(tauxDefaut);
    }

    @Transactional(readOnly = true)
    BigDecimal lire(UUID operateur) {
        organisation.lireOperateur(operateur);   // 404 s'il n'est pas visible par le compte (R4)
        return tauxPour(operateur);
    }

    @Transactional
    BigDecimal modifier(UUID operateur, BigDecimal taux) {
        var u = organisation.exigerModificationOperateur(operateur);
        var ancien = tauxPour(operateur);
        var nouveau = taux.setScale(2, RoundingMode.UNNECESSARY);
        jdbc.fixerTauxFraisOperation(operateur, nouveau);
        journal.enregistrer(EvenementAudit.succes("ORGANISATION.FRAIS_OPERATION_MODIFIES").parActeur(u.compteId(), u.operateurId())
                .surCible("operateur", operateur.toString())
                .avecDetails(Map.of("ancien", ancien.toPlainString(), "nouveau", nouveau.toPlainString())));
        return nouveau;
    }
}
