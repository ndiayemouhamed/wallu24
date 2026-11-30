package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import sn.walloo.iam.internal.ReferentielDroits.Permission;
import sn.walloo.iam.internal.ReferentielDroits.Profil;
import sn.walloo.iam.internal.ReferentielDroits.Role;

class ControleIntegriteDroitsTest {

    @Test
    void referentielCoherent() {
        var ref = new ReferentielDroits(
                List.of(new Permission("01a", "Identification")),
                List.of(new Role("CONNEXION", "Connexion", "CONNEXION", true, List.of("01a"))),
                List.of(new Profil("CLIENT", "Client", List.of("CONNEXION"))));

        assertThat(ControleIntegriteDroits.anomalies(ref)).isEmpty();
    }

    @Test
    void signaleDoublonsReferencesInconnuesRepeteesEtElementsInutilises() {
        var ref = new ReferentielDroits(
                List.of(new Permission("01a", "A"), new Permission("01a", "A bis"), new Permission("02b", "B")),
                List.of(new Role("R1", "R1", "X", true, List.of("01a", "01a", "99z")),
                        new Role("R2", "R2", "X", true, List.of("01a"))),
                List.of(new Profil("P", "P", List.of("R1", "R9"))));

        assertThat(ControleIntegriteDroits.anomalies(ref)).containsExactlyInAnyOrder(
                "permission 01a : code en double",
                "rôle R1 : permission 01a référencé(e) deux fois",
                "rôle R1 : permission inconnu(e) 99z",
                "profil P : rôle inconnu(e) R9",
                "rôle R2 : attribué à aucun profil",
                "permission 02b : présente dans aucun rôle");
    }

    @Test
    void uneCorrectionSurUnRoleDisparuEchoue() {
        var ref = new ReferentielDroits(List.of(), List.of(), List.of());

        assertThatThrownBy(() -> CorrectionsDroits.appliquer(ref))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("absent du référentiel");
    }
}
