package sn.walloo.iam.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Aligne les tables {@code iam.permission}, {@code iam.role}, {@code iam.profile} et leurs liens
 * sur un référentiel déjà contrôlé. Idempotent : sans changement, aucune ligne n'est écrite.
 *
 * <p>Une seule transaction, sous verrou consultatif : deux instances qui démarrent en même
 * temps synchronisent l'une après l'autre. Ce qui n'est plus dans le référentiel est supprimé
 * (les liens suivent par {@code ON DELETE CASCADE}).
 */
@Component
class EcritureDroitsJdbc {

    /** Clé du verrou consultatif PostgreSQL propre à cette synchronisation. */
    static final long CLE_VERROU = 0x57414C4C4F4F0004L;

    record Bilan(int ecritures, int suppressions) {
        boolean aChange() {
            return ecritures > 0 || suppressions > 0;
        }
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;

    EcritureDroitsJdbc(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    @Transactional
    Bilan synchroniser(ReferentielDroits ref) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:cle)").param("cle", CLE_VERROU).query(Integer.class).single();

        int ecritures = 0;
        for (var p : ref.permissions()) {
            ecritures += jdbc.sql("""
                    INSERT INTO iam.permission (code, libelle) VALUES (:code, :libelle)
                    ON CONFLICT (code) DO UPDATE SET libelle = EXCLUDED.libelle
                    WHERE iam.permission.libelle IS DISTINCT FROM EXCLUDED.libelle
                    """).param("code", p.code()).param("libelle", p.libelle()).update();
        }
        for (var r : ref.roles()) {
            ecritures += jdbc.sql("""
                    INSERT INTO iam.role (code, libelle, categorie, verrouille)
                    VALUES (:code, :libelle, :categorie, :verrouille)
                    ON CONFLICT (code) DO UPDATE
                        SET libelle = EXCLUDED.libelle, categorie = EXCLUDED.categorie, verrouille = EXCLUDED.verrouille
                    WHERE (iam.role.libelle, iam.role.categorie, iam.role.verrouille)
                          IS DISTINCT FROM (EXCLUDED.libelle, EXCLUDED.categorie, EXCLUDED.verrouille)
                    """).param("code", r.code()).param("libelle", r.libelle())
                    .param("categorie", r.categorie()).param("verrouille", r.verrouille()).update();
        }
        for (var p : ref.profils()) {
            ecritures += jdbc.sql("""
                    INSERT INTO iam.profile (code, libelle) VALUES (:code, :libelle)
                    ON CONFLICT (code) DO UPDATE SET libelle = EXCLUDED.libelle
                    WHERE iam.profile.libelle IS DISTINCT FROM EXCLUDED.libelle
                    """).param("code", p.code()).param("libelle", p.libelle()).update();
        }

        var liensRolePermission = new ArrayList<Map<String, String>>();
        for (var r : ref.roles()) {
            for (var p : r.permissions()) {
                liensRolePermission.add(Map.of("a", r.code(), "b", p));
            }
        }
        var liensProfilRole = new ArrayList<Map<String, String>>();
        for (var p : ref.profils()) {
            for (var r : p.roles()) {
                liensProfilRole.add(Map.of("a", p.code(), "b", r));
            }
        }
        var rp = json.writeValueAsString(liensRolePermission);
        var pr = json.writeValueAsString(liensProfilRole);

        int suppressions = 0;
        suppressions += jdbc.sql("""
                DELETE FROM iam.role_permission x
                WHERE NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(CAST(:liens AS jsonb)) AS l(a text, b text)
                                  WHERE l.a = x.role_code AND l.b = x.permission_code)
                """).param("liens", rp).update();
        suppressions += jdbc.sql("""
                DELETE FROM iam.profile_role x
                WHERE NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(CAST(:liens AS jsonb)) AS l(a text, b text)
                                  WHERE l.a = x.profile_code AND l.b = x.role_code)
                """).param("liens", pr).update();
        suppressions += supprimerAbsents("iam.profile", ref.profils().stream().map(ReferentielDroits.Profil::code).toList());
        suppressions += supprimerAbsents("iam.role", ref.roles().stream().map(ReferentielDroits.Role::code).toList());
        suppressions += supprimerAbsents("iam.permission", ref.permissions().stream().map(ReferentielDroits.Permission::code).toList());

        ecritures += jdbc.sql("""
                INSERT INTO iam.role_permission (role_code, permission_code)
                SELECT a, b FROM jsonb_to_recordset(CAST(:liens AS jsonb)) AS l(a text, b text)
                ON CONFLICT DO NOTHING
                """).param("liens", rp).update();
        ecritures += jdbc.sql("""
                INSERT INTO iam.profile_role (profile_code, role_code)
                SELECT a, b FROM jsonb_to_recordset(CAST(:liens AS jsonb)) AS l(a text, b text)
                ON CONFLICT DO NOTHING
                """).param("liens", pr).update();

        return new Bilan(ecritures, suppressions);
    }

    private int supprimerAbsents(String table, List<String> codes) {
        // Nom de table fixe (appels ci-dessus), jamais issu d'une entrée.
        return jdbc.sql("DELETE FROM " + table
                        + " WHERE code NOT IN (SELECT jsonb_array_elements_text(CAST(:codes AS jsonb)))")
                .param("codes", json.writeValueAsString(codes)).update();
    }
}
