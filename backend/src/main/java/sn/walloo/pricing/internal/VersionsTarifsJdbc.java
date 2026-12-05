package sn.walloo.pricing.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.pricing.internal.ContenuTarif.FraisTarif;
import sn.walloo.pricing.internal.ContenuTarif.PlageRc;
import sn.walloo.pricing.internal.ContenuTarif.TrancheMoto;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Versions de tarif en base (pricing.version_tarif) et recopie de la version publiée vers les tables du moteur. */
@Component
class VersionsTarifsJdbc {

    enum Statut { BROUILLON, PUBLIEE, ARCHIVEE }

    record Ligne(UUID id, String compagnie, int numero, Statut statut, String commentaire, ContenuTarif contenu,
                 String controle, String controleEmpreinte, String differences, UUID creePar, Instant creeLe,
                 UUID publiePar, Instant publieLe, int version) {}

    private static final TypeReference<List<PlageRc>> PLAGES = new TypeReference<>() {};
    private static final TypeReference<List<FraisTarif>> FRAIS = new TypeReference<>() {};
    private static final TypeReference<List<TrancheMoto>> MOTO = new TypeReference<>() {};
    private static final TypeReference<List<JsonNode>> NOEUDS = new TypeReference<>() {};

    private static final String COLONNES = """
            id, compagnie, numero, statut, commentaire, rc::text AS rc, regles::text AS regles, frais::text AS frais,
            rc_moto::text AS rc_moto,
            controle::text AS controle, controle_empreinte, differences::text AS differences, cree_par, cree_le,
            publie_par, publie_le, version
            """;

    private final JdbcClient jdbc;
    private final JsonMapper json;

    VersionsTarifsJdbc(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    List<Ligne> versions(String compagnie) {
        return jdbc.sql("SELECT " + COLONNES + " FROM pricing.version_tarif WHERE compagnie = :c ORDER BY numero DESC")
                .param("c", compagnie).query(this::ligne).list();
    }

    Optional<Ligne> version(UUID id) {
        return jdbc.sql("SELECT " + COLONNES + " FROM pricing.version_tarif WHERE id = :i").param("i", id).query(this::ligne).optional();
    }

    Optional<Ligne> publiee(String compagnie) {
        return jdbc.sql("SELECT " + COLONNES + " FROM pricing.version_tarif WHERE compagnie = :c AND statut = 'PUBLIEE'")
                .param("c", compagnie).query(this::ligne).optional();
    }

    /** Identifiant et règles de la version publiée (lecture rapide pour le moteur). */
    Optional<ReglesPubliees> reglesPubliees(String compagnie) {
        return jdbc.sql("SELECT id, regles::text FROM pricing.version_tarif WHERE compagnie = :c AND statut = 'PUBLIEE'")
                .param("c", compagnie).query((rs, n) -> new ReglesPubliees(rs.getObject(1, UUID.class), rs.getString(2))).optional();
    }

    record ReglesPubliees(UUID versionId, String regles) {}

    List<JsonNode> lireRegles(String texte) {
        return json.readValue(texte, NOEUDS);
    }

    boolean brouillonExiste(String compagnie) {
        return jdbc.sql("SELECT count(*) FROM pricing.version_tarif WHERE compagnie = :c AND statut = 'BROUILLON'")
                .param("c", compagnie).query(Long.class).single() > 0;
    }

    /** Compagnies ayant au moins une version, ou un barème ou des frais chargés. */
    List<String> compagniesTarifees() {
        return jdbc.sql("""
                SELECT compagnie FROM pricing.version_tarif UNION SELECT compagnie FROM pricing.tarif_rc
                UNION SELECT compagnie FROM pricing.tarif_rc_moto UNION SELECT compagnie FROM pricing.frais_compagnie ORDER BY 1
                """).query(String.class).list();
    }

    UUID inserer(String compagnie, Statut statut, String commentaire, ContenuTarif contenu, UUID auteur, Instant maintenant) {
        var id = UUID.randomUUID();
        var numero = jdbc.sql("SELECT coalesce(max(numero), 0) + 1 FROM pricing.version_tarif WHERE compagnie = :c")
                .param("c", compagnie).query(Integer.class).single();
        jdbc.sql("""
                INSERT INTO pricing.version_tarif (id, compagnie, numero, statut, commentaire, rc, regles, frais, rc_moto, cree_par,
                                                   cree_le, modifie_le, publie_par, publie_le)
                VALUES (:id, :c, :n, :s, :com, CAST(:rc AS jsonb), CAST(:regles AS jsonb), CAST(:frais AS jsonb),
                        CAST(:moto AS jsonb), :auteur, :m, :m, :publiePar, :publieLe)
                """).param("id", id).param("c", compagnie).param("n", numero).param("s", statut.name()).param("com", commentaire)
                .param("moto", json.writeValueAsString(contenu.rcMoto()))
                .param("rc", json.writeValueAsString(contenu.rc())).param("regles", json.writeValueAsString(contenu.regles()))
                .param("frais", json.writeValueAsString(contenu.frais())).param("auteur", auteur).param("m", utc(maintenant))
                .param("publiePar", statut == Statut.PUBLIEE ? auteur : null)
                .param("publieLe", statut == Statut.PUBLIEE ? utc(maintenant) : null).update();
        return id;
    }

    /** Remplace le contenu d'un brouillon (le contrôle précédent devient caduc par son empreinte). */
    int modifier(UUID id, String commentaire, ContenuTarif contenu, int version, Instant maintenant) {
        return jdbc.sql("""
                UPDATE pricing.version_tarif SET commentaire = :com, rc = CAST(:rc AS jsonb), regles = CAST(:regles AS jsonb),
                       frais = CAST(:frais AS jsonb), rc_moto = CAST(:moto AS jsonb), modifie_le = :m, version = version + 1
                WHERE id = :id AND version = :v AND statut = 'BROUILLON'
                """).param("id", id).param("com", commentaire).param("rc", json.writeValueAsString(contenu.rc()))
                .param("moto", json.writeValueAsString(contenu.rcMoto()))
                .param("regles", json.writeValueAsString(contenu.regles())).param("frais", json.writeValueAsString(contenu.frais()))
                .param("v", version).param("m", utc(maintenant)).update();
    }

    void enregistrerControle(UUID id, Object controle, String empreinte) {
        jdbc.sql("UPDATE pricing.version_tarif SET controle = CAST(:c AS jsonb), controle_empreinte = :e WHERE id = :id")
                .param("id", id).param("c", json.writeValueAsString(controle)).param("e", empreinte).update();
    }

    int supprimerBrouillon(UUID id) {
        return jdbc.sql("DELETE FROM pricing.version_tarif WHERE id = :id AND statut = 'BROUILLON'").param("id", id).update();
    }

    /** Archive la version publiée de la compagnie, publie le brouillon et recopie barème et frais pour le moteur. */
    int publier(Ligne brouillon, Object differences, UUID auteur, Instant maintenant) {
        jdbc.sql("UPDATE pricing.version_tarif SET statut = 'ARCHIVEE' WHERE compagnie = :c AND statut = 'PUBLIEE'")
                .param("c", brouillon.compagnie()).update();
        var n = jdbc.sql("""
                UPDATE pricing.version_tarif SET statut = 'PUBLIEE', publie_par = :a, publie_le = :m, modifie_le = :m,
                       differences = CAST(:d AS jsonb), version = version + 1
                WHERE id = :id AND version = :v AND statut = 'BROUILLON'
                """).param("id", brouillon.id()).param("a", auteur).param("m", utc(maintenant))
                .param("d", json.writeValueAsString(differences)).param("v", brouillon.version()).update();
        if (n == 0) {
            return 0;
        }
        recopier(brouillon.compagnie(), brouillon.contenu(), "version " + brouillon.numero());
        return n;
    }

    private void recopier(String compagnie, ContenuTarif contenu, String source) {
        jdbc.sql("DELETE FROM pricing.tarif_rc WHERE compagnie = :c").param("c", compagnie).update();
        for (var l : contenu.lignesRc(compagnie, source)) {
            jdbc.sql("""
                    INSERT INTO pricing.tarif_rc (compagnie, categorie, energie, puissance_cv, remorque, montant_fcfa, source)
                    VALUES (:c, :cat, :e, :p, :r, :m, :s)
                    """).param("c", compagnie).param("cat", l.categorie()).param("e", l.energie().name())
                    .param("p", l.puissanceCv()).param("r", l.remorque()).param("m", l.montant()).param("s", l.source()).update();
        }
        jdbc.sql("DELETE FROM pricing.tarif_rc_moto WHERE compagnie = :c").param("c", compagnie).update();
        for (var m : contenu.rcMoto()) {
            jdbc.sql("""
                    INSERT INTO pricing.tarif_rc_moto (compagnie, engin, cylindree_min, cylindree_max, montant_fcfa, source)
                    VALUES (:c, :e, :min, :max, :m, :s)
                    """).param("c", compagnie).param("e", m.engin().name()).param("min", m.de()).param("max", m.a())
                    .param("m", m.montant()).param("s", source).update();
        }
        jdbc.sql("DELETE FROM pricing.frais_compagnie WHERE compagnie = :c").param("c", compagnie).update();
        for (var f : contenu.frais()) {
            var p = ContenuTarif.parametre(f);
            jdbc.sql("""
                    INSERT INTO pricing.frais_compagnie (compagnie, ordre, code, libelle, type, taux_pourcent, base, montant)
                    VALUES (:c, :o, :code, :l, :t, :taux, :b, :m)
                    """).param("c", compagnie).param("o", f.ordre()).param("code", f.code()).param("l", f.libelle())
                    .param("t", p.type().name()).param("taux", p.tauxPourcent())
                    .param("b", p.base() == null ? null : p.base().name()).param("m", p.montant()).update();
        }
    }

    // ---------- Lecture des tables du moteur (première version d'une compagnie) ----------

    List<LecteurBaremesRc.Ligne> lignesRc(String compagnie) {
        return jdbc.sql("""
                SELECT categorie, energie, puissance_cv, remorque, montant_fcfa, source FROM pricing.tarif_rc WHERE compagnie = :c
                """).param("c", compagnie).query((rs, n) -> new LecteurBaremesRc.Ligne(compagnie, rs.getString(1),
                        sn.walloo.pricing.api.Energie.valueOf(rs.getString(2)), rs.getInt(3), rs.getBoolean(4), rs.getInt(5),
                        rs.getString(6))).list();
    }

    List<LecteurBaremesMoto.Ligne> lignesMoto(String compagnie) {
        return jdbc.sql("""
                SELECT engin, cylindree_min, cylindree_max, montant_fcfa, source FROM pricing.tarif_rc_moto WHERE compagnie = :c
                """).param("c", compagnie).query((rs, n) -> new LecteurBaremesMoto.Ligne(compagnie,
                        sn.walloo.pricing.api.Engin.valueOf(rs.getString(1)), rs.getInt(2),
                        rs.getObject(3) == null ? null : rs.getInt(3), rs.getInt(4), rs.getString(5))).list();
    }

    /**
     * Reprise moto d'une version publiée avant l'assurance moto : son barème moto (vide) et ses règles
     * reçoivent ceux chargés au premier démarrage, sans changer son numéro (les primes Auto ne bougent pas).
     */
    void completerPubliee(UUID id, List<TrancheMoto> rcMoto, List<JsonNode> regles) {
        jdbc.sql("UPDATE pricing.version_tarif SET rc_moto = CAST(:moto AS jsonb), regles = CAST(:regles AS jsonb) WHERE id = :id")
                .param("id", id).param("moto", json.writeValueAsString(rcMoto)).param("regles", json.writeValueAsString(regles))
                .update();
    }

    List<FraisTarif> frais(String compagnie) {
        return jdbc.sql("""
                SELECT ordre, code, libelle, type, taux_pourcent, base, montant FROM pricing.frais_compagnie
                WHERE compagnie = :c AND actif ORDER BY ordre
                """).param("c", compagnie).query((rs, n) -> new FraisTarif(rs.getInt(1), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getBigDecimal(5) == null ? null : rs.getBigDecimal(5).stripTrailingZeros().toPlainString(),
                        rs.getString(6), rs.getObject(7) == null ? null : rs.getLong(7))).list();
    }

    // ---------- Outils ----------

    private Ligne ligne(ResultSet rs, int n) throws SQLException {
        var contenu = new ContenuTarif(json.readValue(rs.getString("rc"), PLAGES), json.readValue(rs.getString("regles"), NOEUDS),
                json.readValue(rs.getString("frais"), FRAIS), json.readValue(rs.getString("rc_moto"), MOTO));
        return new Ligne(rs.getObject("id", UUID.class), rs.getString("compagnie"), rs.getInt("numero"),
                Statut.valueOf(rs.getString("statut")), rs.getString("commentaire"), contenu, rs.getString("controle"),
                rs.getString("controle_empreinte"), rs.getString("differences"), rs.getObject("cree_par", UUID.class),
                instant(rs, "cree_le"), rs.getObject("publie_par", UUID.class), instant(rs, "publie_le"), rs.getInt("version"));
    }

    private static Instant instant(ResultSet rs, String colonne) throws SQLException {
        var t = rs.getObject(colonne, OffsetDateTime.class);
        return t == null ? null : t.toInstant();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    String ecrire(Object valeur) {
        return json.writeValueAsString(valeur);
    }

    <T> T lire(String texte, Class<T> type) {
        return json.readValue(texte, type);
    }
}
