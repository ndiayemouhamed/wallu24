package sn.walloo.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class EvenementAuditTest {

    @ParameterizedTest
    @ValueSource(strings = {"connexion", "CONNEXION", "IAM.", ".CONNEXION", "IAM.connexion", "IAM CONNEXION"})
    void actionMalFormeeRefusee(String action) {
        assertThatThrownBy(() -> EvenementAudit.succes(action)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void constructionParEtapes() {
        var compte = UUID.randomUUID();
        var operateur = UUID.randomUUID();
        var e = EvenementAudit.echec("IAM.CONNEXION")
                .parActeur(compte, operateur)
                .surCible("COMPTE", compte.toString())
                .depuis("10.0.0.1", "req-42");

        assertThat(e.resultat()).isEqualTo(EvenementAudit.Resultat.ECHEC);
        assertThat(e.acteurCompteId()).isEqualTo(compte);
        assertThat(e.cibleType()).isEqualTo("COMPTE");
        assertThat(e.adresseIp()).isEqualTo("10.0.0.1");
        assertThat(e.survenuLe()).isNull();
    }

    @Test
    void detailsCopiesEtNonModifiables() {
        var details = new HashMap<String, Object>();
        details.put("canal", "mobile");
        var e = EvenementAudit.succes("IAM.CONNEXION").avecDetails(details);
        details.put("ajout", "après coup");

        assertThat(e.details()).containsOnlyKeys("canal");
        assertThatThrownBy(() -> e.details().put("x", 1)).isInstanceOf(UnsupportedOperationException.class);
    }
}
