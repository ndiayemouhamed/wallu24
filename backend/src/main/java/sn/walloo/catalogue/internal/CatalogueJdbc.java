package sn.walloo.catalogue.internal;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.catalogue.api.Catalogue;
import sn.walloo.common.api.StockageObjets;

/** Chargement du catalogue en base et requêtes de lecture. */
@Component
class CatalogueJdbc implements Catalogue {

    static final String NOM_REFERENTIEL = "catalogue";
    private static final long CLE_VERROU = 0x57414C4C4F4F0007L;

    private final JdbcClient jdbc;
    private final StockageObjets stockage;

    CatalogueJdbc(JdbcClient jdbc, StockageObjets stockage) {
        this.jdbc = jdbc;
        this.stockage = stockage;
    }

    // ---------- Chargement ----------

    /** Remplace tout le catalogue si son empreinte a changé ; renvoie vrai si un chargement a eu lieu. */
    @Transactional
    boolean charger(ReferentielCatalogue ref, String empreinte, Instant maintenant) {
        jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(:c)").param("c", CLE_VERROU).query(Integer.class).single();
        var actuelle = jdbc.sql("SELECT empreinte FROM catalogue.referentiel WHERE nom = :n")
                .param("n", NOM_REFERENTIEL).query(String.class).optional();
        if (actuelle.filter(empreinte::equals).isPresent()) {
            return false;
        }
        for (var table : List.of("compagnie_garantie", "produit_sous_branche", "produit_branche", "garantie",
                "sous_branche", "branche", "compagnie")) {
            jdbc.sql("DELETE FROM catalogue." + table).update();   // noms fixes
        }
        for (var c : ref.compagnies()) {
            jdbc.sql("""
                    INSERT INTO catalogue.compagnie (code, source_id, nom, adresse, contact_nom, telephone, email, registre_commerce)
                    VALUES (:code, :id, :nom, :adresse, :contact, :tel, :email, :rc)
                    """).param("code", c.code()).param("id", c.sourceId()).param("nom", c.nom()).param("adresse", c.adresse())
                    .param("contact", c.contactNom()).param("tel", c.telephone()).param("email", c.email())
                    .param("rc", c.registreCommerce()).update();
        }
        for (var b : ref.branches()) {
            jdbc.sql("""
                    INSERT INTO catalogue.branche (id, code, type, libelle, description, slogan, actif)
                    VALUES (:id, :code, :type, :libelle, :description, :slogan, :actif)
                    """).param("id", b.id()).param("code", b.code()).param("type", b.type()).param("libelle", b.libelle())
                    .param("description", b.description()).param("slogan", b.slogan()).param("actif", b.actif()).update();
        }
        for (var s : ref.sousBranches()) {
            jdbc.sql("""
                    INSERT INTO catalogue.sous_branche (id, code, categorie, branche_id, libelle, description, slogan, actif,
                                                        titre_application, sous_titre_application)
                    VALUES (:id, :code, :cat, :branche, :libelle, :description, :slogan, :actif, :titre, :sousTitre)
                    """).param("id", s.id()).param("code", s.code()).param("cat", s.categorie()).param("branche", s.brancheId())
                    .param("libelle", s.libelle()).param("description", s.description()).param("slogan", s.slogan())
                    .param("actif", s.actif()).param("titre", s.titreApplication()).param("sousTitre", s.sousTitreApplication())
                    .update();
        }
        for (var g : ref.garanties()) {
            jdbc.sql("""
                    INSERT INTO catalogue.garantie (code, source_id, branche_id, libelle, description, actif, obligatoire)
                    VALUES (:code, :id, :branche, :libelle, :description, :actif, :obligatoire)
                    """).param("code", g.code()).param("id", g.sourceId()).param("branche", g.brancheId())
                    .param("libelle", g.libelle()).param("description", g.description()).param("actif", g.actif())
                    .param("obligatoire", g.obligatoire()).update();
        }
        for (var p : ref.produitsBranche()) {
            jdbc.sql("""
                    INSERT INTO catalogue.produit_branche (code, compagnie_code, branche_id, libelle, description, slogan, actif)
                    VALUES (:code, :compagnie, :branche, :libelle, :description, :slogan, :actif)
                    """).param("code", p.code()).param("compagnie", p.compagnie()).param("branche", p.brancheId())
                    .param("libelle", p.libelle()).param("description", p.description()).param("slogan", p.slogan())
                    .param("actif", p.actif()).update();
        }
        for (var p : ref.produitsSousBranche()) {
            jdbc.sql("""
                    INSERT INTO catalogue.produit_sous_branche (code, compagnie_code, categorie, libelle, description, slogan, actif)
                    VALUES (:code, :compagnie, :cat, :libelle, :description, :slogan, :actif)
                    """).param("code", p.code()).param("compagnie", p.compagnie()).param("cat", p.categorie())
                    .param("libelle", p.libelle()).param("description", p.description()).param("slogan", p.slogan())
                    .param("actif", p.actif()).update();
        }
        for (var g : ref.garantiesCompagnies()) {
            jdbc.sql("""
                    INSERT INTO catalogue.compagnie_garantie (code, compagnie_code, garantie_code, libelle, description, slogan, actif)
                    VALUES (:code, :compagnie, :garantie, :libelle, :description, :slogan, :actif)
                    """).param("code", g.code()).param("compagnie", g.compagnie()).param("garantie", g.garantie())
                    .param("libelle", g.libelle()).param("description", g.description()).param("slogan", g.slogan())
                    .param("actif", g.actif()).update();
        }
        jdbc.sql("""
                INSERT INTO catalogue.referentiel (nom, empreinte, charge_le) VALUES (:n, :e, :m)
                ON CONFLICT (nom) DO UPDATE SET empreinte = EXCLUDED.empreinte, charge_le = EXCLUDED.charge_le
                """).param("n", NOM_REFERENTIEL).param("e", empreinte).param("m", maintenant.atOffset(ZoneOffset.UTC)).update();
        return true;
    }

    // ---------- Lecture publique ----------

    /** C3 : branche active ayant au moins un produit actif d'une compagnie active. */
    List<BrancheVue> branchesProposees() {
        return jdbc.sql("""
                SELECT b.id, b.type, b.libelle, b.description, b.slogan
                FROM catalogue.branche b
                WHERE b.actif AND EXISTS (
                    SELECT 1 FROM catalogue.produit_branche p JOIN catalogue.compagnie c ON c.code = p.compagnie_code
                    WHERE p.branche_id = b.id AND p.actif AND c.actif)
                ORDER BY b.code
                """).query((rs, n) -> new BrancheVue(rs.getInt("id"), rs.getString("type"), rs.getString("libelle"),
                        rs.getString("description"), rs.getString("slogan"))).list();
    }

    @Override
    public List<GarantieVue> garantiesActives(int brancheId) {
        return jdbc.sql("""
                SELECT code, libelle, description, obligatoire FROM catalogue.garantie
                WHERE branche_id = :b AND actif ORDER BY source_id
                """).param("b", brancheId).query((rs, n) -> new GarantieVue(rs.getString("code"), rs.getString("libelle"),
                        rs.getString("description"), rs.getBoolean("obligatoire"))).list();
    }

    @Override
    public Optional<FicheCompagnie> fiche(String code) {
        return jdbc.sql("SELECT code, nom, adresse, telephone, email, logo_cle FROM catalogue.compagnie WHERE code = :c")
                .param("c", code).query((rs, n) -> {
                    var cle = rs.getString("logo_cle");
                    var logo = cle == null ? null : stockage.lire(cle).map(StockageObjets.Objet::contenu).orElse(null);
                    return new FicheCompagnie(rs.getString("code"), rs.getString("nom"), rs.getString("adresse"),
                            rs.getString("telephone"), rs.getString("email"), logo);
                }).optional();
    }

    @Override
    public List<CompagnieVue> compagniesActives() {
        return jdbc.sql("SELECT code, nom, telephone FROM catalogue.compagnie WHERE actif ORDER BY nom")
                .query((rs, n) -> new CompagnieVue(rs.getString("code"), rs.getString("nom"), rs.getString("telephone"))).list();
    }

    @Override
    public List<CompagnieVue> compagniesProposant(String typeBranche) {
        return jdbc.sql("""
                SELECT c.code, c.nom, c.telephone FROM catalogue.compagnie c
                WHERE c.actif AND EXISTS (
                    SELECT 1 FROM catalogue.produit_branche p JOIN catalogue.branche b ON b.id = p.branche_id
                    WHERE p.compagnie_code = c.code AND p.actif AND b.type = :t)
                ORDER BY c.nom
                """).param("t", typeBranche)
                .query((rs, n) -> new CompagnieVue(rs.getString("code"), rs.getString("nom"), rs.getString("telephone"))).list();
    }

    /** Le catalogue a-t-il déjà été chargé une fois (la base est alors la source, BO-T2) ? */
    Optional<String> empreinteChargee() {
        return jdbc.sql("SELECT empreinte FROM catalogue.referentiel WHERE nom = :n")
                .param("n", NOM_REFERENTIEL).query(String.class).optional();
    }

    @Override
    public Optional<Integer> brancheProposee(String type) {
        return branchesProposees().stream().filter(b -> b.type().equals(type)).map(BrancheVue::id).findFirst();
    }

    @Override
    public List<CategorieVue> categoriesActives(String typeBranche) {
        return jdbc.sql("""
                SELECT s.categorie, s.libelle, s.titre_application, s.sous_titre_application
                FROM catalogue.sous_branche s JOIN catalogue.branche b ON b.id = s.branche_id
                WHERE s.actif AND b.type = :t ORDER BY s.code
                """).param("t", typeBranche).query((rs, n) -> {
                    var titre = rs.getString("titre_application");
                    return new CategorieVue(rs.getString("categorie"), rs.getString("libelle"),
                            titre == null || titre.isBlank() ? rs.getString("libelle") : titre, rs.getString("sous_titre_application"));
                }).list();
    }

    @Override
    public boolean garantieAccordee(String compagnie, String garantie) {
        return jdbc.sql("""
                SELECT count(*) FROM catalogue.compagnie_garantie
                WHERE compagnie_code = :c AND garantie_code = :g AND actif
                """).param("c", compagnie).param("g", garantie).query(Long.class).single() > 0;
    }

    record BrancheVue(int id, String type, String libelle, String description, String slogan) {}
}
