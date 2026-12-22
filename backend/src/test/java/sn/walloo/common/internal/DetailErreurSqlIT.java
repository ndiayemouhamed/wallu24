package sn.walloo.common.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.sql.SQLException;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import sn.walloo.support.PostgresTestcontainer;

/** Une vraie erreur PostgreSQL ne recopie pas la ligne refusée (données personnelles) dans son message. */
@SpringBootTest
@Import(PostgresTestcontainer.class)
class DetailErreurSqlIT {

    @Autowired DataSource dataSource;

    @Test
    void leMessageNeContientPasLaLigneRefusee() throws SQLException {
        try (var connexion = dataSource.getConnection(); var instruction = connexion.createStatement()) {
            instruction.execute("CREATE TEMP TABLE essai_detail (nom text UNIQUE, age int CONSTRAINT age_positif CHECK (age > 0))");
            try {
                instruction.execute("INSERT INTO essai_detail VALUES ('Diop', 30)");

                var controle = catchThrowableOfType(SQLException.class,
                        () -> instruction.execute("INSERT INTO essai_detail VALUES ('Ndiaye', -1)"));
                var doublon = catchThrowableOfType(SQLException.class,
                        () -> instruction.execute("INSERT INTO essai_detail VALUES ('Diop', 31)"));

                // La contrainte reste nommée : assez pour le diagnostic.
                assertThat(controle).hasMessageContaining("age_positif");
                assertThat(controle.getMessage()).doesNotContain("Ndiaye");
                assertThat(doublon).hasMessageContaining("essai_detail_nom_key");
                assertThat(doublon.getMessage()).doesNotContain("Diop");
            } finally {
                instruction.execute("DROP TABLE essai_detail");
            }
        }
    }
}
