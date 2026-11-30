package sn.walloo.iam.internal;

import static sn.walloo.iam.internal.CompteJdbc.utc;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Accès à {@code iam.refresh_token} : un enregistrement par refresh token émis, repéré par son empreinte. */
@Component
class SessionJdbc {

    record Session(UUID id, UUID compteId, UUID famille, String appareil, Instant expireLe, Instant revoqueLe,
                   UUID remplacePar) {}

    private final JdbcClient jdbc;

    SessionJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void inserer(UUID id, UUID compte, UUID famille, String empreinte, String appareil, Instant emisLe, Instant expireLe) {
        jdbc.sql("""
                INSERT INTO iam.refresh_token (id, account_id, famille, empreinte, appareil, emis_le, expire_le)
                VALUES (:id, :c, :f, :e, :a, :emis, :exp)
                """).param("id", id).param("c", compte).param("f", famille).param("e", empreinte)
                .param("a", appareil).param("emis", utc(emisLe)).param("exp", utc(expireLe)).update();
    }

    /** Verrouille la ligne : deux échanges simultanés du même token ne peuvent pas réussir tous les deux. */
    Optional<Session> parEmpreintePourMiseAJour(String empreinte) {
        return jdbc.sql("""
                SELECT id, account_id, famille, appareil, expire_le, revoque_le, remplace_par
                FROM iam.refresh_token WHERE empreinte = :e FOR UPDATE
                """).param("e", empreinte).query(SessionJdbc::session).optional();
    }

    void revoquer(UUID id, Instant quand, UUID remplacePar) {
        jdbc.sql("""
                UPDATE iam.refresh_token SET revoque_le = :q, remplace_par = :r WHERE id = :id AND revoque_le IS NULL
                """).param("q", utc(quand)).param("r", remplacePar).param("id", id).update();
    }

    /** Révoque tous les tokens encore valides de la famille ; renvoie leur nombre. */
    int revoquerFamille(UUID famille, Instant quand) {
        return jdbc.sql("UPDATE iam.refresh_token SET revoque_le = :q WHERE famille = :f AND revoque_le IS NULL")
                .param("q", utc(quand)).param("f", famille).update();
    }

    private static Session session(ResultSet rs, int ligne) throws SQLException {
        var revoque = rs.getObject("revoque_le", OffsetDateTime.class);
        return new Session(
                rs.getObject("id", UUID.class),
                rs.getObject("account_id", UUID.class),
                rs.getObject("famille", UUID.class),
                rs.getString("appareil"),
                rs.getObject("expire_le", OffsetDateTime.class).toInstant(),
                revoque == null ? null : revoque.toInstant(),
                rs.getObject("remplace_par", UUID.class));
    }
}
