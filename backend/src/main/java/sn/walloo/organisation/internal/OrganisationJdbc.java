package sn.walloo.organisation.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import sn.walloo.organisation.internal.MessagesOrganisation.OperateurSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.ReseauSaisie;
import sn.walloo.organisation.internal.MessagesOrganisation.Statut;

/**
 * Accès à {@code organisation.operateur} et {@code organisation.reseau}.
 * Les noms de table et de colonne en SQL dynamique viennent de constantes, jamais d'une entrée.
 */
@Component
class OrganisationJdbc {

    enum Table {
        OPERATEUR("organisation.operateur"), RESEAU("organisation.reseau");

        final String nom;

        Table(String nom) {
            this.nom = nom;
        }
    }

    record LigneOperateur(UUID id, String code, Statut statut, String logoCle, String logoType,
                          OperateurSaisie saisie, int version, Instant creeLe, Instant modifieLe) {}

    record LigneReseau(UUID id, UUID operateurId, String code, Statut statut, String logoCle, String logoType,
                       ReseauSaisie saisie, int version, Instant creeLe, Instant modifieLe) {}

    record Logo(String cle, String type) {}

    private final JdbcClient jdbc;

    OrganisationJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---------- Opérateurs ----------

    int prochainNumeroOperateur() {
        return jdbc.sql("SELECT nextval('organisation.operateur_numero_seq')").query(Long.class).single().intValue();
    }

    UUID insererOperateur(String code, OperateurSaisie s, Instant maintenant) {
        return jdbc.sql("""
                INSERT INTO organisation.operateur
                    (code, nom, adresse, ville, pays, telephone, email, contact_nom, contact_prenom,
                     contact_telephone, contact_email, ninea, registre_commerce, site_web, cree_le, modifie_le)
                VALUES (:code, :nom, :adresse, :ville, :pays, :telephone, :email, :contactNom, :contactPrenom,
                        :contactTelephone, :contactEmail, :ninea, :registre, :siteWeb, :m, :m)
                RETURNING id
                """).param("code", code).params(parametres(s)).param("m", utc(maintenant))
                .query(UUID.class).single();
    }

    /** Renvoie le nombre de lignes modifiées : 0 si la version ne correspond plus. */
    int modifierOperateur(UUID id, OperateurSaisie s, Instant maintenant) {
        return jdbc.sql("""
                UPDATE organisation.operateur SET
                    nom = :nom, adresse = :adresse, ville = :ville, pays = :pays, telephone = :telephone,
                    email = :email, contact_nom = :contactNom, contact_prenom = :contactPrenom,
                    contact_telephone = :contactTelephone, contact_email = :contactEmail, ninea = :ninea,
                    registre_commerce = :registre, site_web = :siteWeb, statut = :statut,
                    version = version + 1, modifie_le = :m
                WHERE id = :id AND version = :version
                """).params(parametres(s)).param("statut", s.statut().name()).param("version", s.version())
                .param("m", utc(maintenant)).param("id", id).update();
    }

    Optional<LigneOperateur> operateur(UUID id) {
        return jdbc.sql("SELECT * FROM organisation.operateur WHERE id = :id").param("id", id)
                .query(OrganisationJdbc::ligneOperateur).optional();
    }

    boolean operateurExiste(UUID id) {
        return jdbc.sql("SELECT count(*) FROM organisation.operateur WHERE id = :id").param("id", id)
                .query(Long.class).single() > 0;
    }

    /** @param seulement si non nul, restreint à cet opérateur (cloisonnement R4) */
    List<LigneOperateur> operateurs(ParametresListe p, UUID seulement) {
        var filtre = filtre(p, seulement, "id");
        return jdbc.sql("SELECT * FROM organisation.operateur" + filtre.where()
                        + " ORDER BY " + p.ordreSql() + ", id LIMIT :limite OFFSET :decalage")
                .params(filtre.valeurs()).param("limite", p.taille()).param("decalage", p.decalage())
                .query(OrganisationJdbc::ligneOperateur).list();
    }

    long compterOperateurs(ParametresListe p, UUID seulement) {
        var filtre = filtre(p, seulement, "id");
        return jdbc.sql("SELECT count(*) FROM organisation.operateur" + filtre.where())
                .params(filtre.valeurs()).query(Long.class).single();
    }

    // ---------- Réseaux ----------

    UUID insererReseau(ReseauSaisie s, Instant maintenant) {
        return jdbc.sql("""
                INSERT INTO organisation.reseau
                    (operateur_id, code, nom, adresse, ville, pays, telephone, email, site_web, ninea,
                     registre_commerce, taux_remuneration, cree_le, modifie_le)
                VALUES (:operateurId, :code, :nom, :adresse, :ville, :pays, :telephone, :email, :siteWeb, :ninea,
                        :registre, :taux, :m, :m)
                RETURNING id
                """).params(parametres(s)).param("operateurId", s.operateurId()).param("code", s.code())
                .param("m", utc(maintenant)).query(UUID.class).single();
    }

    int modifierReseau(UUID id, ReseauSaisie s, Instant maintenant) {
        return jdbc.sql("""
                UPDATE organisation.reseau SET
                    nom = :nom, adresse = :adresse, ville = :ville, pays = :pays, telephone = :telephone,
                    email = :email, site_web = :siteWeb, ninea = :ninea, registre_commerce = :registre,
                    taux_remuneration = :taux, statut = :statut, version = version + 1, modifie_le = :m
                WHERE id = :id AND version = :version
                """).params(parametres(s)).param("statut", s.statut().name()).param("version", s.version())
                .param("m", utc(maintenant)).param("id", id).update();
    }

    Optional<LigneReseau> reseau(UUID id) {
        return jdbc.sql("SELECT * FROM organisation.reseau WHERE id = :id").param("id", id)
                .query(OrganisationJdbc::ligneReseau).optional();
    }

    List<LigneReseau> reseaux(ParametresListe p, UUID operateur) {
        var filtre = filtre(p, operateur, "operateur_id");
        return jdbc.sql("SELECT * FROM organisation.reseau" + filtre.where()
                        + " ORDER BY " + p.ordreSql() + ", id LIMIT :limite OFFSET :decalage")
                .params(filtre.valeurs()).param("limite", p.taille()).param("decalage", p.decalage())
                .query(OrganisationJdbc::ligneReseau).list();
    }

    long compterReseaux(ParametresListe p, UUID operateur) {
        var filtre = filtre(p, operateur, "operateur_id");
        return jdbc.sql("SELECT count(*) FROM organisation.reseau" + filtre.where())
                .params(filtre.valeurs()).query(Long.class).single();
    }

    // ---------- Commun ----------

    /**
     * Une autre ligne porte-t-elle déjà cette valeur ? Comparaison insensible à la casse.
     * @param colonne nom de colonne fixe (appelant), jamais une entrée
     */
    boolean valeurPrise(Table table, String colonne, String valeur, UUID saufId) {
        if (valeur == null || valeur.isBlank()) {
            return false;
        }
        return jdbc.sql("SELECT count(*) FROM " + table.nom + " WHERE lower(" + colonne + ") = lower(:v)"
                        + (saufId == null ? "" : " AND id <> :id"))
                .param("v", valeur).params(saufId == null ? Map.of() : Map.of("id", saufId))
                .query(Long.class).single() > 0;
    }

    /** Remplace le logo (sans changer la version : sous-ressource) ; renvoie l'ancien. */
    Optional<Logo> remplacerLogo(Table table, UUID id, Logo nouveau, Instant maintenant) {
        var ancien = jdbc.sql("SELECT logo_cle, logo_type FROM " + table.nom + " WHERE id = :id FOR UPDATE")
                .param("id", id).query((rs, n) -> rs.getString("logo_cle") == null ? null
                        : new Logo(rs.getString("logo_cle"), rs.getString("logo_type")))
                .list().stream().filter(java.util.Objects::nonNull).findFirst();
        jdbc.sql("UPDATE " + table.nom + " SET logo_cle = :c, logo_type = :t, modifie_le = :m WHERE id = :id")
                .param("c", nouveau == null ? null : nouveau.cle()).param("t", nouveau == null ? null : nouveau.type())
                .param("m", utc(maintenant)).param("id", id).update();
        return ancien;
    }

    private record Filtre(String where, Map<String, Object> valeurs) {}

    private static Filtre filtre(ParametresListe p, UUID restriction, String colonneRestriction) {
        var conditions = new ArrayList<String>();
        var valeurs = new java.util.HashMap<String, Object>();
        if (restriction != null) {
            conditions.add(colonneRestriction + " = :restriction");
            valeurs.put("restriction", restriction);
        }
        if (p.statut() != null) {
            conditions.add("statut = :statut");
            valeurs.put("statut", p.statut().name());
        }
        if (p.recherche() != null) {
            conditions.add("unaccent(lower(code || ' ' || nom || ' ' || ville)) LIKE unaccent(:motif) ESCAPE '\\'");
            valeurs.put("motif", p.motifRecherche());
        }
        return new Filtre(conditions.isEmpty() ? "" : " WHERE " + String.join(" AND ", conditions), valeurs);
    }

    private static Map<String, Object> parametres(OperateurSaisie s) {
        var m = new java.util.HashMap<String, Object>();
        m.put("nom", s.nom());
        m.put("adresse", s.adresse());
        m.put("ville", s.ville());
        m.put("pays", s.pays());
        m.put("telephone", s.telephone());
        m.put("email", s.email());
        m.put("contactNom", s.contactNom());
        m.put("contactPrenom", s.contactPrenom());
        m.put("contactTelephone", s.contactTelephone());
        m.put("contactEmail", s.contactEmail());
        m.put("ninea", s.ninea());
        m.put("registre", s.registreCommerce());
        m.put("siteWeb", s.siteWeb());
        return m;
    }

    private static Map<String, Object> parametres(ReseauSaisie s) {
        var m = new java.util.HashMap<String, Object>();
        m.put("nom", s.nom());
        m.put("adresse", s.adresse());
        m.put("ville", s.ville());
        m.put("pays", s.pays());
        m.put("telephone", s.telephone());
        m.put("email", s.email());
        m.put("siteWeb", s.siteWeb());
        m.put("ninea", s.ninea());
        m.put("registre", s.registreCommerce());
        m.put("taux", s.tauxRemuneration());
        return m;
    }

    private static LigneOperateur ligneOperateur(ResultSet rs, int n) throws SQLException {
        var saisie = new OperateurSaisie(rs.getString("nom"), rs.getString("adresse"), rs.getString("ville"),
                rs.getString("pays"), rs.getString("telephone"), rs.getString("email"), rs.getString("contact_nom"),
                rs.getString("contact_prenom"), rs.getString("contact_telephone"), rs.getString("contact_email"),
                rs.getString("ninea"), rs.getString("registre_commerce"), rs.getString("site_web"),
                Statut.valueOf(rs.getString("statut")), rs.getInt("version"));
        return new LigneOperateur(rs.getObject("id", UUID.class), rs.getString("code"), saisie.statut(),
                rs.getString("logo_cle"), rs.getString("logo_type"), saisie, rs.getInt("version"),
                instant(rs, "cree_le"), instant(rs, "modifie_le"));
    }

    private static LigneReseau ligneReseau(ResultSet rs, int n) throws SQLException {
        var saisie = new MessagesOrganisation.ReseauSaisie(rs.getObject("operateur_id", UUID.class), rs.getString("code"),
                rs.getString("nom"), rs.getString("adresse"), rs.getString("ville"), rs.getString("pays"),
                rs.getString("telephone"), rs.getString("email"), rs.getString("site_web"), rs.getString("ninea"),
                rs.getString("registre_commerce"), rs.getBigDecimal("taux_remuneration"),
                Statut.valueOf(rs.getString("statut")), rs.getInt("version"));
        return new LigneReseau(rs.getObject("id", UUID.class), saisie.operateurId(), saisie.code(), saisie.statut(),
                rs.getString("logo_cle"), rs.getString("logo_type"), saisie, rs.getInt("version"),
                instant(rs, "cree_le"), instant(rs, "modifie_le"));
    }

    private static Instant instant(ResultSet rs, String colonne) throws SQLException {
        return rs.getObject(colonne, OffsetDateTime.class).toInstant();
    }

    static OffsetDateTime utc(Instant instant) {
        return instant == null ? null : instant.atOffset(ZoneOffset.UTC);
    }

    // ---------- Frais d'opération (lot 2) ----------

    /** Taux fixé par l'opérateur, ou vide s'il suit le taux par défaut (ou si l'opérateur n'existe pas). */
    java.util.Optional<java.math.BigDecimal> tauxFraisOperation(UUID operateur) {
        return jdbc.sql("SELECT taux_frais_operation FROM organisation.operateur WHERE id = :id")
                .param("id", operateur).query((rs, n) -> java.util.Optional.ofNullable(rs.getBigDecimal(1))).optional()
                .flatMap(taux -> taux);
    }

    void fixerTauxFraisOperation(UUID operateur, java.math.BigDecimal taux) {
        jdbc.sql("UPDATE organisation.operateur SET taux_frais_operation = :t WHERE id = :id")
                .param("t", taux).param("id", operateur).update();
    }
}
