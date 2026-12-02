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

    /** Une connexion encore ouverte (une famille de refresh tokens). */
    record Appareil(UUID famille, String appareil, Instant connecteLe, Instant derniereActivite) {}

    /** Connexions ouvertes du compte : au moins un token de la famille ni révoqué ni expiré. */
    java.util.List<Appareil> appareils(UUID compte, Instant maintenant) {
        return jdbc.sql("""
                SELECT famille, (array_agg(appareil ORDER BY emis_le DESC))[1] AS appareil,
                       min(emis_le) AS connecte_le, max(emis_le) AS derniere_activite
                FROM iam.refresh_token
                WHERE account_id = :c
                GROUP BY famille
                HAVING bool_or(revoque_le IS NULL AND expire_le > :m)
                ORDER BY max(emis_le) DESC
                """).param("c", compte).param("m", utc(maintenant))
                .query((rs, n) -> new Appareil(rs.getObject("famille", UUID.class), rs.getString("appareil"),
                        rs.getObject("connecte_le", OffsetDateTime.class).toInstant(),
                        rs.getObject("derniere_activite", OffsetDateTime.class).toInstant()))
                .list();
    }

    /** Ferme une connexion du compte ; 0 si la famille n'est pas à lui ou déjà fermée. */
    int revoquerFamilleDuCompte(UUID compte, UUID famille, Instant quand) {
        return jdbc.sql("UPDATE iam.refresh_token SET revoque_le = :q WHERE account_id = :c AND famille = :f AND revoque_le IS NULL")
                .param("q", utc(quand)).param("c", compte).param("f", famille).update();
    }

    /** Ferme toutes les connexions du compte sauf {@code garder} (peut être null : toutes) ; renvoie le nombre de familles fermées. */
    int revoquerSauf(UUID compte, UUID garder, Instant quand) {
        return jdbc.sql("""
                WITH fermes AS (
                    UPDATE iam.refresh_token SET revoque_le = :q
                    WHERE account_id = :c AND revoque_le IS NULL AND (CAST(:g AS uuid) IS NULL OR famille <> CAST(:g AS uuid))
                    RETURNING famille)
                SELECT count(DISTINCT famille) FROM fermes
                """).param("q", utc(quand)).param("c", compte).param("g", garder).query(Integer.class).single();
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
