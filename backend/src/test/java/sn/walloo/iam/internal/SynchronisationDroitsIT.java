package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.support.PostgresTestcontainer;

/** Le démarrage charge le référentiel corrigé en base ; une resynchronisation répare toute dérive. */
@SpringBootTest
@Import(PostgresTestcontainer.class)
class SynchronisationDroitsIT {

    @Autowired JdbcClient jdbc;
    @Autowired EcritureDroitsJdbc ecriture;

    private final ReferentielDroits attendu =
            SynchronisationDroits.referentielCorrige(new LecteurReferentielDroits(new ChargeurJsonc()));

    @Test
    void leDemarrageAChargeLeReferentielCorrige() {
        assertThat(compter("iam.profile")).isEqualTo(9);
        assertThat(compter("iam.role")).isEqualTo(44);
        assertThat(compter("iam.permission")).isEqualTo(136);
        assertThat(compter("iam.role_permission"))
                .isEqualTo(attendu.roles().stream().mapToLong(r -> r.permissions().size()).sum());
        assertThat(compter("iam.profile_role"))
                .isEqualTo(attendu.profils().stream().mapToLong(p -> p.roles().size()).sum());

        assertThat(lien("iam.profile_role", "profile_code", "CLIENT", "role_code", "ANALYSE_CLIENT")).isTrue();
        assertThat(lien("iam.role_permission", "role_code", "COMPTE_CREDIT_RESEAU", "permission_code", "32c")).isTrue();
        assertThat(jdbc.sql("SELECT count(*) FROM common.audit_event WHERE action = :a")
                .param("a", SynchronisationDroits.ACTION_AUDIT).query(Long.class).single()).isPositive();
    }

    @Test
    void uneSecondeSynchronisationNEcritRien() {
        assertThat(ecriture.synchroniser(attendu)).isEqualTo(new EcritureDroitsJdbc.Bilan(0, 0));
    }

    @Test
    void laSynchronisationReparerUneDerive() {
        jdbc.sql("INSERT INTO iam.permission (code, libelle) VALUES ('99zz', 'Permission étrangère')").update();
        jdbc.sql("INSERT INTO iam.role_permission (role_code, permission_code) VALUES ('MANAGER_CONNEXION', '99zz')").update();
        jdbc.sql("UPDATE iam.role SET libelle = 'Modifié à la main' WHERE code = 'MANAGER_CONNEXION'").update();
        jdbc.sql("DELETE FROM iam.profile_role WHERE profile_code = 'CLIENT' AND role_code = 'ANALYSE_CLIENT'").update();

        var bilan = ecriture.synchroniser(attendu);

        assertThat(bilan.aChange()).isTrue();
        assertThat(jdbc.sql("SELECT count(*) FROM iam.permission WHERE code = '99zz'").query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT libelle FROM iam.role WHERE code = 'MANAGER_CONNEXION'").query(String.class).single())
                .isEqualTo(attendu.role("MANAGER_CONNEXION").orElseThrow().libelle());
        assertThat(lien("iam.profile_role", "profile_code", "CLIENT", "role_code", "ANALYSE_CLIENT")).isTrue();
        assertThat(ecriture.synchroniser(attendu)).isEqualTo(new EcritureDroitsJdbc.Bilan(0, 0));
    }

    private long compter(String table) {
        return jdbc.sql("SELECT count(*) FROM " + table).query(Long.class).single();
    }

    private boolean lien(String table, String colA, String a, String colB, String b) {
        return jdbc.sql("SELECT count(*) FROM " + table + " WHERE " + colA + " = :a AND " + colB + " = :b")
                .param("a", a).param("b", b).query(Long.class).single() == 1;
    }
}
