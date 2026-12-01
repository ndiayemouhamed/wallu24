package sn.walloo.souscription.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.catalogue.api.Catalogue;
import sn.walloo.catalogue.api.Catalogue.FicheCompagnie;
import sn.walloo.organisation.api.Reseaux;
import sn.walloo.souscription.internal.MessagesSouscription.Contrat;

/**
 * Données des documents d'un contrat (attestation, note d'opération) : le contrat, plus ce qui
 * n'est pas dans sa vue API (coordonnées et logo de la compagnie, marque et modèle tirés du
 * véhicule enregistré par le client, opérateur de la vente).
 */
@Service
class DocumentsContrat {

    /**
     * @param numeroAttestation et {@code cleSecurite} : délivrés par l'assureur (système national
     *     des attestations) ; nuls tant qu'ils ne sont pas transmis à Walloo24
     */
    record Donnees(Contrat contrat, FicheCompagnie compagnie, String marque, String modele, LocalDate finVisiteTechnique,
                   String operateur, Instant souscritLe, String numeroAttestation, String cleSecurite) {}

    private final JdbcClient jdbc;
    private final Catalogue catalogue;
    private final Reseaux reseaux;

    DocumentsContrat(JdbcClient jdbc, Catalogue catalogue, Reseaux reseaux) {
        this.jdbc = jdbc;
        this.catalogue = catalogue;
        this.reseaux = reseaux;
    }

    private record Complements(UUID operateurId, String marque, String modele, LocalDate finVisiteTechnique) {}

    @Transactional(readOnly = true)
    Donnees donnees(Contrat c) {
        var plus = jdbc.sql("""
                SELECT d.operateur_id, o.marque, o.modele, o.fin_visite_technique
                FROM souscription.contrat c JOIN souscription.devis d ON d.id = c.devis_id
                LEFT JOIN souscription.objet o ON o.client_id = c.client_id AND o.immatriculation_cle = c.immatriculation_cle
                WHERE c.id = :id
                """).param("id", c.id()).query((rs, n) -> new Complements(rs.getObject("operateur_id", UUID.class),
                        rs.getString("marque"), rs.getString("modele"), rs.getObject("fin_visite_technique", LocalDate.class)))
                .optional().orElse(new Complements(null, null, null, null));
        var fiche = catalogue.fiche(c.compagnie().code())
                .orElse(new FicheCompagnie(c.compagnie().code(), c.compagnie().nom(), null, null, null, null));
        var souscritLe = c.paiement() != null && c.paiement().payeLe() != null ? c.paiement().payeLe() : c.creeLe();
        return new Donnees(c, fiche, plus.marque(), plus.modele(), plus.finVisiteTechnique(),
                reseaux.nomOperateur(plus.operateurId()).orElse(null), souscritLe, null, null);
    }
}
