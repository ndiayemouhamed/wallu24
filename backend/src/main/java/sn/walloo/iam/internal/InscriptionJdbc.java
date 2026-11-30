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
import sn.walloo.iam.internal.MessagesInscription.Civilite;
import sn.walloo.iam.internal.MessagesInscription.InscriptionRequete;
import sn.walloo.iam.internal.MessagesInscription.TypeClient;

/** Accès à {@code iam.inscription} et {@code iam.client}. */
@Component
class InscriptionJdbc {

    record Enregistrement(UUID id, String telephone, TypeClient type, Civilite civilite, String nom, String prenom,
                          String email, String codeEmpreinte, Instant codeExpireLe, int essaisRestants,
                          int renvoisRestants, Instant dernierEnvoiLe, Instant verifieeLe, Instant finaliseeLe) {}

    private final JdbcClient jdbc;

    InscriptionJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void inserer(UUID id, InscriptionRequete r, String ip, String empreinte, Instant expire, int essais, int renvois,
                 Instant maintenant) {
        jdbc.sql("""
                INSERT INTO iam.inscription (id, telephone, type, civilite, nom, prenom, email, adresse_ip,
                    code_empreinte, code_expire_le, essais_restants, renvois_restants, dernier_envoi_le, cree_le)
                VALUES (:id, :t, :ty, :c, :n, :p, :e, :ip, :h, :x, :es, :re, :m, :m)
                """).param("id", id).param("t", r.telephone()).param("ty", r.type().name()).param("c", r.civilite().name())
                .param("n", r.nom().trim()).param("p", r.prenom().trim()).param("e", vide(r.email()))
                .param("ip", ip).param("h", empreinte).param("x", utc(expire)).param("es", essais).param("re", renvois)
                .param("m", utc(maintenant)).update();
    }

    /** Verrouille la ligne jusqu'à la fin de la transaction (essais, renvois). */
    Optional<Enregistrement> pourMiseAJour(UUID id) {
        return jdbc.sql("SELECT * FROM iam.inscription WHERE id = :id FOR UPDATE")
                .param("id", id).query(InscriptionJdbc::enregistrement).optional();
    }

    long depuisTelephone(String telephone, Instant depuis) {
        return jdbc.sql("SELECT count(*) FROM iam.inscription WHERE telephone = :t AND cree_le > :d")
                .param("t", telephone).param("d", utc(depuis)).query(Long.class).single();
    }

    long depuisAdresse(String ip, Instant depuis) {
        return jdbc.sql("SELECT count(*) FROM iam.inscription WHERE adresse_ip = :ip AND cree_le > :d")
                .param("ip", ip).param("d", utc(depuis)).query(Long.class).single();
    }

    void enregistrerEssaiFaux(UUID id, int essaisRestants) {
        jdbc.sql("UPDATE iam.inscription SET essais_restants = :e WHERE id = :id")
                .param("e", essaisRestants).param("id", id).update();
    }

    void nouveauCode(UUID id, String empreinte, Instant expire, int essais, int renvoisRestants, Instant maintenant) {
        jdbc.sql("""
                UPDATE iam.inscription SET code_empreinte = :h, code_expire_le = :x, essais_restants = :e,
                    renvois_restants = :r, dernier_envoi_le = :m
                WHERE id = :id
                """).param("h", empreinte).param("x", utc(expire)).param("e", essais).param("r", renvoisRestants)
                .param("m", utc(maintenant)).param("id", id).update();
    }

    /** Numéro vérifié ; le code secret doit être choisi avant {@code limite}. */
    void marquerVerifiee(UUID id, Instant maintenant, Instant limite) {
        jdbc.sql("UPDATE iam.inscription SET verifiee_le = :m, code_expire_le = :x WHERE id = :id")
                .param("m", utc(maintenant)).param("x", utc(limite)).param("id", id).update();
    }

    void marquerFinalisee(UUID id, UUID compte, Instant maintenant) {
        jdbc.sql("UPDATE iam.inscription SET finalisee_le = :m, account_id = :a WHERE id = :id")
                .param("m", utc(maintenant)).param("a", compte).param("id", id).update();
    }

    void creerClient(UUID compte, Enregistrement e) {
        jdbc.sql("""
                INSERT INTO iam.client (account_id, type, civilite, nom, prenom, email)
                VALUES (:a, :ty, :c, :n, :p, :e)
                """).param("a", compte).param("ty", e.type().name()).param("c", e.civilite().name())
                .param("n", e.nom()).param("p", e.prenom()).param("e", e.email()).update();
    }

    private static String vide(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static Enregistrement enregistrement(ResultSet rs, int ligne) throws SQLException {
        return new Enregistrement(
                rs.getObject("id", UUID.class), rs.getString("telephone"),
                TypeClient.valueOf(rs.getString("type")), Civilite.valueOf(rs.getString("civilite")),
                rs.getString("nom"), rs.getString("prenom"), rs.getString("email"), rs.getString("code_empreinte"),
                instant(rs, "code_expire_le"), rs.getInt("essais_restants"), rs.getInt("renvois_restants"),
                instant(rs, "dernier_envoi_le"), instant(rs, "verifiee_le"), instant(rs, "finalisee_le"));
    }

    private static Instant instant(ResultSet rs, String colonne) throws SQLException {
        var valeur = rs.getObject(colonne, OffsetDateTime.class);
        return valeur == null ? null : valeur.toInstant();
    }
}
