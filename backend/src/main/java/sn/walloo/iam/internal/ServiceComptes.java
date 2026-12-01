package sn.walloo.iam.internal;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import sn.walloo.iam.api.Comptes;

@Service
class ServiceComptes implements Comptes {

    private final JdbcClient jdbc;

    ServiceComptes(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<String> nom(UUID compteId) {
        if (compteId == null) {
            return Optional.empty();
        }
        return jdbc.sql("SELECT coalesce(login, telephone) FROM iam.account WHERE id = :i").param("i", compteId)
                .query(String.class).optional();
    }
}
