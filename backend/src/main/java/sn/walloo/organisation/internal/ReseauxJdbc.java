package sn.walloo.organisation.internal;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.organisation.api.Reseaux;

/** {@link Reseaux} : recherche d'un réseau vendeur par son code. */
@Component
class ReseauxJdbc implements Reseaux {

    private final JdbcClient jdbc;

    ReseauxJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<ReseauVendeur> actifParCode(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        return jdbc.sql("""
                SELECT r.id, r.operateur_id, r.code, r.nom
                FROM organisation.reseau r JOIN organisation.operateur o ON o.id = r.operateur_id
                WHERE upper(r.code) = upper(:c) AND r.statut = 'ACTIF' AND o.statut = 'ACTIF'
                """).param("c", code.strip())
                .query((rs, n) -> new ReseauVendeur(rs.getObject("id", UUID.class), rs.getObject("operateur_id", UUID.class),
                        rs.getString("code"), rs.getString("nom"))).optional();
    }

    @Override
    public Optional<String> nomOperateur(UUID id) {
        if (id == null) {
            return Optional.empty();
        }
        return jdbc.sql("SELECT nom FROM organisation.operateur WHERE id = :id").param("id", id).query(String.class).optional();
    }
}
