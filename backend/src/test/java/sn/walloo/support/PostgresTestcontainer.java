package sn.walloo.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * PostgreSQL jetable pour les tests d'intégration (Docker requis).
 * Même version majeure que docker-compose. Le rôle applicatif est créé
 * par {@code init-test-roles.sql}, comme le fait docker/postgres/init en local.
 */
@TestConfiguration(proxyBeanMethods = false)
public class PostgresTestcontainer {

    public static final String IMAGE = "postgres:16-alpine";

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer(IMAGE).withInitScript("init-test-roles.sql");
    }
}
