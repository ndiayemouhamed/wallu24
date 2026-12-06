package sn.walloo.catalogue.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieCreation;
import sn.walloo.catalogue.internal.MessagesCatalogue.CompagnieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.GarantieAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.GarantieModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.LibellesModification;
import sn.walloo.catalogue.internal.MessagesCatalogue.ProduitResume;
import sn.walloo.catalogue.internal.MessagesCatalogue.SousBrancheAdmin;
import sn.walloo.catalogue.internal.MessagesCatalogue.SousBrancheModification;

/**
 * Lecture et écriture du catalogue par le back office (BO-T2). Les modifications portent la
 * version lue : 0 ligne modifiée = version périmée (ou ligne absente, vérifiée avant).
 */
@Component
class AdministrationCatalogueJdbc {

    private final JdbcClient jdbc;

    AdministrationCatalogueJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---------- Compagnies ----------

    record Logo(String cle, String type) {}

    private static final String SELECT_COMPAGNIE = """
            SELECT c.code, c.nom, c.adresse, c.contact_nom, c.telephone, c.email, c.registre_commerce, c.actif,
                   c.logo_cle, c.version,
                   (SELECT count(*) FROM catalogue.produit_branche p WHERE p.compagnie_code = c.code AND p.actif) AS produits
            FROM catalogue.compagnie c
            """;

    List<CompagnieAdmin> compagnies() {
        return jdbc.sql(SELECT_COMPAGNIE + " ORDER BY lower(c.nom)").query(AdministrationCatalogueJdbc::compagnie).list();
    }

    Optional<CompagnieAdmin> compagnie(String code) {
        return jdbc.sql(SELECT_COMPAGNIE + " WHERE c.code = :c").param("c", code)
                .query(AdministrationCatalogueJdbc::compagnie).optional();
    }

    boolean compagnieExiste(String code) {
        return jdbc.sql("SELECT count(*) FROM catalogue.compagnie WHERE code = :c").param("c", code)
                .query(Long.class).single() > 0;
    }

    boolean nomCompagniePris(String nom, String saufCode) {
        return jdbc.sql("SELECT count(*) FROM catalogue.compagnie WHERE lower(nom) = lower(:n) AND code <> :s")
                .param("n", nom).param("s", saufCode == null ? "" : saufCode).query(Long.class).single() > 0;
    }

    void insererCompagnie(CompagnieCreation s, Instant maintenant) {
        jdbc.sql("""
                INSERT INTO catalogue.compagnie (code, nom, adresse, contact_nom, telephone, email, registre_commerce, actif, modifie_le)
                VALUES (:code, :nom, :adresse, :contact, :tel, :email, :rc, true, :m)
                """).param("code", s.code()).param("nom", s.nom()).param("adresse", s.adresse())
                .param("contact", s.contactNom()).param("tel", s.telephone()).param("email", s.email())
                .param("rc", s.registreCommerce()).param("m", utc(maintenant)).update();
    }

    int modifierCompagnie(String code, CompagnieModification s, Instant maintenant) {
        return jdbc.sql("""
                UPDATE catalogue.compagnie SET nom = :nom, adresse = :adresse, contact_nom = :contact, telephone = :tel,
                       email = :email, registre_commerce = :rc, actif = :actif, version = version + 1, modifie_le = :m
                WHERE code = :code AND version = :v
                """).param("code", code).param("nom", s.nom()).param("adresse", s.adresse())
                .param("contact", s.contactNom()).param("tel", s.telephone()).param("email", s.email())
                .param("rc", s.registreCommerce()).param("actif", s.actif()).param("v", s.version())
                .param("m", utc(maintenant)).update();
    }

    Optional<Logo> logo(String code) {
        return jdbc.sql("SELECT logo_cle, logo_type FROM catalogue.compagnie WHERE code = :c AND logo_cle IS NOT NULL")
                .param("c", code).query((rs, n) -> new Logo(rs.getString(1), rs.getString(2))).optional();
    }

    /** Remplace le logo (ou le retire si {@code logo} est nul) ; renvoie l'ancien. */
    Optional<Logo> remplacerLogo(String code, Logo logo, Instant maintenant) {
        var ancien = logo(code);
        jdbc.sql("""
                UPDATE catalogue.compagnie SET logo_cle = :cle, logo_type = :type, version = version + 1, modifie_le = :m
                WHERE code = :c
                """).param("c", code).param("cle", logo == null ? null : logo.cle())
                .param("type", logo == null ? null : logo.type()).param("m", utc(maintenant)).update();
        return ancien;
    }

    private static CompagnieAdmin compagnie(ResultSet rs, int n) throws SQLException {
        var code = rs.getString("code");
        return new CompagnieAdmin(code, rs.getString("nom"), rs.getString("adresse"), rs.getString("contact_nom"),
                rs.getString("telephone"), rs.getString("email"), rs.getString("registre_commerce"), rs.getBoolean("actif"),
                rs.getString("logo_cle") == null ? null : "/catalogue/compagnies/" + code + "/logo",
                rs.getInt("produits"), rs.getInt("version"));
    }

    // ---------- Catalogue générique ----------

    record LigneBranche(int id, int code, String type, String libelle, String description, String slogan, boolean actif,
                        int version) {}

    List<LigneBranche> branches() {
        return jdbc.sql("SELECT id, code, type, libelle, description, slogan, actif, version FROM catalogue.branche ORDER BY code")
                .query((rs, n) -> new LigneBranche(rs.getInt("id"), rs.getInt("code"), rs.getString("type"),
                        rs.getString("libelle"), rs.getString("description"), rs.getString("slogan"), rs.getBoolean("actif"),
                        rs.getInt("version"))).list();
    }

    Optional<LigneBranche> branche(int id) {
        return branches().stream().filter(b -> b.id() == id).findFirst();
    }

    List<SousBrancheAdmin> sousBranches(int brancheId) {
        return jdbc.sql("""
                SELECT id, code, categorie, libelle, description, slogan, actif, version, titre_application, sous_titre_application
                FROM catalogue.sous_branche WHERE branche_id = :b ORDER BY code
                """).param("b", brancheId).query((rs, n) -> new SousBrancheAdmin(rs.getInt("id"), rs.getInt("code"),
                        rs.getString("categorie"), rs.getString("libelle"), rs.getString("description"),
                        rs.getString("slogan"), rs.getBoolean("actif"), rs.getInt("version"),
                        rs.getString("titre_application"), rs.getString("sous_titre_application"))).list();
    }

    List<GarantieAdmin> garanties(int brancheId) {
        return jdbc.sql("""
                SELECT code, libelle, description, obligatoire, actif, version FROM catalogue.garantie
                WHERE branche_id = :b ORDER BY source_id
                """).param("b", brancheId).query((rs, n) -> new GarantieAdmin(rs.getString("code"), rs.getString("libelle"),
                        rs.getString("description"), rs.getBoolean("obligatoire"), rs.getBoolean("actif"),
                        rs.getInt("version"))).list();
    }

    boolean sousBrancheExiste(int id) {
        return jdbc.sql("SELECT count(*) FROM catalogue.sous_branche WHERE id = :i").param("i", id).query(Long.class).single() > 0;
    }

    Optional<Boolean> garantieObligatoire(String code) {
        return jdbc.sql("SELECT obligatoire FROM catalogue.garantie WHERE code = :c").param("c", code)
                .query(Boolean.class).optional();
    }

    int modifierBranche(int id, LibellesModification s) {
        return jdbc.sql("""
                UPDATE catalogue.branche SET libelle = :l, description = :d, slogan = :s, actif = :a, version = version + 1
                WHERE id = :i AND version = :v
                """).param("i", id).param("l", s.libelle()).param("d", s.description()).param("s", s.slogan())
                .param("a", s.actif()).param("v", s.version()).update();
    }

    int modifierSousBranche(int id, SousBrancheModification s) {
        return jdbc.sql("""
                UPDATE catalogue.sous_branche SET libelle = :l, description = :d, slogan = :s, titre_application = :ta,
                       sous_titre_application = :sta, actif = :a, version = version + 1
                WHERE id = :i AND version = :v
                """).param("i", id).param("l", s.libelle()).param("d", s.description()).param("s", s.slogan())
                .param("ta", s.titreApplication()).param("sta", s.sousTitreApplication())
                .param("a", s.actif()).param("v", s.version()).update();
    }

    int modifierGarantie(String code, GarantieModification s) {
        return jdbc.sql("""
                UPDATE catalogue.garantie SET libelle = :l, description = :d, actif = :a, version = version + 1
                WHERE code = :c AND version = :v
                """).param("c", code).param("l", s.libelle()).param("d", s.description()).param("a", s.actif())
                .param("v", s.version()).update();
    }

    // ---------- Produits ----------

    record LigneProduit(String code, String compagnie, String compagnieNom, int brancheId, String brancheType,
                        String brancheLibelle, String libelle, String description, String slogan, boolean actif, int version) {}

    private static final String SELECT_PRODUIT = """
            SELECT p.code, p.compagnie_code, c.nom AS compagnie_nom, p.branche_id, b.type, b.libelle AS branche_libelle,
                   p.libelle, p.description, p.slogan, p.actif, p.version
            FROM catalogue.produit_branche p
            JOIN catalogue.compagnie c ON c.code = p.compagnie_code
            JOIN catalogue.branche b ON b.id = p.branche_id
            """;

    List<ProduitResume> produits() {
        return jdbc.sql("""
                SELECT p.code, p.compagnie_code, c.nom AS compagnie_nom, p.branche_id, b.type, b.libelle AS branche_libelle,
                       p.libelle, p.actif,
                       (SELECT count(*) FROM catalogue.compagnie_garantie g JOIN catalogue.garantie gg ON gg.code = g.garantie_code
                        WHERE g.compagnie_code = p.compagnie_code AND gg.branche_id = p.branche_id AND g.actif) AS garanties,
                       (SELECT count(*) FROM catalogue.produit_sous_branche s JOIN catalogue.sous_branche ss ON ss.categorie = s.categorie
                        WHERE s.compagnie_code = p.compagnie_code AND ss.branche_id = p.branche_id AND s.actif) AS categories
                FROM catalogue.produit_branche p
                JOIN catalogue.compagnie c ON c.code = p.compagnie_code
                JOIN catalogue.branche b ON b.id = p.branche_id
                ORDER BY lower(c.nom), b.code
                """).query((rs, n) -> new ProduitResume(rs.getString("code"), rs.getString("compagnie_code"),
                        rs.getString("compagnie_nom"), rs.getInt("branche_id"), rs.getString("type"),
                        rs.getString("branche_libelle"), rs.getString("libelle"), rs.getBoolean("actif"),
                        rs.getInt("garanties"), rs.getInt("categories"))).list();
    }

    Optional<LigneProduit> produit(String code) {
        return jdbc.sql(SELECT_PRODUIT + " WHERE p.code = :c").param("c", code).query((rs, n) -> new LigneProduit(
                rs.getString("code"), rs.getString("compagnie_code"), rs.getString("compagnie_nom"), rs.getInt("branche_id"),
                rs.getString("type"), rs.getString("branche_libelle"), rs.getString("libelle"), rs.getString("description"),
                rs.getString("slogan"), rs.getBoolean("actif"), rs.getInt("version"))).optional();
    }

    boolean produitExiste(String compagnie, int brancheId) {
        return jdbc.sql("SELECT count(*) FROM catalogue.produit_branche WHERE compagnie_code = :c AND branche_id = :b")
                .param("c", compagnie).param("b", brancheId).query(Long.class).single() > 0;
    }

    boolean codeProduitPris(String code) {
        return jdbc.sql("SELECT count(*) FROM catalogue.produit_branche WHERE code = :c").param("c", code)
                .query(Long.class).single() > 0;
    }

    void insererProduit(String code, String compagnie, int brancheId, Instant maintenant) {
        jdbc.sql("""
                INSERT INTO catalogue.produit_branche (code, compagnie_code, branche_id, actif, modifie_le)
                VALUES (:code, :c, :b, false, :m)
                """).param("code", code).param("c", compagnie).param("b", brancheId).param("m", utc(maintenant)).update();
    }

    int modifierProduit(String code, String libelle, String description, String slogan, boolean actif, int version,
                        Instant maintenant) {
        return jdbc.sql("""
                UPDATE catalogue.produit_branche SET libelle = :l, description = :d, slogan = :s, actif = :a,
                       version = version + 1, modifie_le = :m
                WHERE code = :c AND version = :v
                """).param("c", code).param("l", libelle).param("d", description).param("s", slogan).param("a", actif)
                .param("v", version).param("m", utc(maintenant)).update();
    }

    /** Catégories proposées par la compagnie dans cette branche (lignes actives). */
    List<String> categoriesProposees(String compagnie, int brancheId) {
        return jdbc.sql("""
                SELECT s.categorie FROM catalogue.produit_sous_branche s
                JOIN catalogue.sous_branche ss ON ss.categorie = s.categorie
                WHERE s.compagnie_code = :c AND ss.branche_id = :b AND s.actif
                """).param("c", compagnie).param("b", brancheId).query(String.class).list();
    }

    /** Garanties de la branche accordées par la compagnie (lignes actives). */
    List<String> garantiesAccordees(String compagnie, int brancheId) {
        return jdbc.sql("""
                SELECT g.garantie_code FROM catalogue.compagnie_garantie g
                JOIN catalogue.garantie gg ON gg.code = g.garantie_code
                WHERE g.compagnie_code = :c AND gg.branche_id = :b AND g.actif
                """).param("c", compagnie).param("b", brancheId).query(String.class).list();
    }

    void remplacerCategories(String compagnie, int brancheId, Collection<String> categories) {
        jdbc.sql("""
                DELETE FROM catalogue.produit_sous_branche s USING catalogue.sous_branche ss
                WHERE ss.categorie = s.categorie AND s.compagnie_code = :c AND ss.branche_id = :b
                """).param("c", compagnie).param("b", brancheId).update();
        for (var cat : categories) {
            jdbc.sql("""
                    INSERT INTO catalogue.produit_sous_branche (code, compagnie_code, categorie, actif)
                    VALUES (:code, :c, :cat, true)
                    """).param("code", compagnie + "-" + cat).param("c", compagnie).param("cat", cat).update();
        }
    }

    void remplacerGaranties(String compagnie, int brancheId, Collection<String> garanties) {
        jdbc.sql("""
                DELETE FROM catalogue.compagnie_garantie g USING catalogue.garantie gg
                WHERE gg.code = g.garantie_code AND g.compagnie_code = :c AND gg.branche_id = :b
                """).param("c", compagnie).param("b", brancheId).update();
        for (var g : garanties) {
            jdbc.sql("""
                    INSERT INTO catalogue.compagnie_garantie (code, compagnie_code, garantie_code, actif)
                    VALUES (:code, :c, :g, true)
                    """).param("code", compagnie + "-" + g).param("c", compagnie).param("g", g).update();
        }
    }

    private static java.time.OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
