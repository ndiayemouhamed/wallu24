package sn.walloo.souscription.internal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Accès à {@code souscription.devis} et au contrôle de double assurance sur {@code souscription.contrat}. */
@Component
class DevisJdbc {

    /** Ligne de {@code souscription.devis} ; les JSON restent en texte. */
    record Ligne(UUID id, UUID clientId, String compagnieCode, String compagnieNom, String vehicule, String immatriculationCle,
                 String lignes, String frais, int dureeMois, LocalDate dateDebut, LocalDate dateFin, long primeNette,
                 long totalFrais, long primeTtc, BigDecimal tauxFraisOperation, long fraisOperation, long totalAPayer,
                 UUID reseauId, String reseauCode, String reseauNom, UUID operateurId, Instant valideJusquA,
                 UUID contratId, Instant creeLe, String remiseCode, Integer remisePourcentage, long remiseMontant) {}

    private final JdbcClient jdbc;

    DevisJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    void inserer(Ligne d) {
        jdbc.sql("""
                INSERT INTO souscription.devis (id, client_id, compagnie_code, compagnie_nom, vehicule, immatriculation_cle,
                    lignes, frais, duree_mois, date_debut, date_fin, prime_nette, total_frais, prime_ttc,
                    taux_frais_operation, frais_operation, total_a_payer, reseau_id, reseau_code, reseau_nom, operateur_id,
                    valide_jusqua, cree_le, remise_code, remise_pourcentage, remise_montant)
                VALUES (:id, :client, :cc, :cn, CAST(:vehicule AS jsonb), :immat, CAST(:lignes AS jsonb), CAST(:frais AS jsonb),
                    :duree, :debut, :fin, :nette, :tfrais, :ttc, :taux, :fop, :total, :rid, :rcode, :rnom, :op, :valide, :cree,
                    :remCode, :remPct, :remMontant)
                """)
                .param("id", d.id()).param("client", d.clientId()).param("cc", d.compagnieCode()).param("cn", d.compagnieNom())
                .param("vehicule", d.vehicule()).param("immat", d.immatriculationCle()).param("lignes", d.lignes())
                .param("frais", d.frais()).param("duree", d.dureeMois()).param("debut", d.dateDebut()).param("fin", d.dateFin())
                .param("nette", d.primeNette()).param("tfrais", d.totalFrais()).param("ttc", d.primeTtc())
                .param("taux", d.tauxFraisOperation()).param("fop", d.fraisOperation()).param("total", d.totalAPayer())
                .param("rid", d.reseauId()).param("rcode", d.reseauCode()).param("rnom", d.reseauNom()).param("op", d.operateurId())
                .param("valide", utc(d.valideJusquA())).param("cree", utc(d.creeLe()))
                .param("remCode", d.remiseCode()).param("remPct", d.remisePourcentage()).param("remMontant", d.remiseMontant()).update();
    }

    Optional<Ligne> duClient(UUID id, UUID client) {
        return jdbc.sql("SELECT * FROM souscription.devis WHERE id = :id AND client_id = :c")
                .param("id", id).param("c", client).query(DevisJdbc::ligne).optional();
    }

    List<Ligne> recentsDuClient(UUID client, Instant depuis) {
        return jdbc.sql("SELECT * FROM souscription.devis WHERE client_id = :c AND cree_le >= :d AND NOT masque ORDER BY cree_le DESC")
                .param("c", client).param("d", utc(depuis)).query(DevisJdbc::ligne).list();
    }

    /** Masque un devis non payé du client ; faux s'il n'existe pas pour ce client. */
    boolean masquer(UUID id, UUID client) {
        return jdbc.sql("UPDATE souscription.devis SET masque = true WHERE id = :id AND client_id = :c")
                .param("id", id).param("c", client).update() > 0;
    }

    /** Un contrat actif (ou programmé) couvre-t-il déjà ce véhicule sur une période qui chevauche (P5) ? */
    boolean vehiculeDejaAssure(String immatriculationCle, LocalDate debut, LocalDate fin) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM souscription.contrat
                    WHERE immatriculation_cle = :k AND statut = 'ACTIF' AND date_debut <= :fin AND date_fin >= :debut)
                """).param("k", immatriculationCle).param("debut", debut).param("fin", fin).query(Boolean.class).single();
    }

    private static Ligne ligne(ResultSet rs, int n) throws SQLException {
        return new Ligne(rs.getObject("id", UUID.class), rs.getObject("client_id", UUID.class), rs.getString("compagnie_code"),
                rs.getString("compagnie_nom"), rs.getString("vehicule"), rs.getString("immatriculation_cle"),
                rs.getString("lignes"), rs.getString("frais"), rs.getInt("duree_mois"),
                rs.getObject("date_debut", LocalDate.class), rs.getObject("date_fin", LocalDate.class),
                rs.getLong("prime_nette"), rs.getLong("total_frais"), rs.getLong("prime_ttc"),
                rs.getBigDecimal("taux_frais_operation"), rs.getLong("frais_operation"), rs.getLong("total_a_payer"),
                rs.getObject("reseau_id", UUID.class), rs.getString("reseau_code"), rs.getString("reseau_nom"),
                rs.getObject("operateur_id", UUID.class), instant(rs, "valide_jusqua"), rs.getObject("contrat_id", UUID.class),
                instant(rs, "cree_le"), rs.getString("remise_code"), (Integer) rs.getObject("remise_pourcentage"), rs.getLong("remise_montant"));
    }

    private static Instant instant(ResultSet rs, String colonne) throws SQLException {
        var v = rs.getObject(colonne, OffsetDateTime.class);
        return v == null ? null : v.toInstant();
    }

    static OffsetDateTime utc(Instant i) {
        return i == null ? null : i.atOffset(ZoneOffset.UTC);
    }
}
