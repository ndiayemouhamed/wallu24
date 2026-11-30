package sn.walloo.souscription.internal;

import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.EvenementAudit;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.JournalAudit;
import sn.walloo.common.api.StockageObjets;
import sn.walloo.souscription.internal.MessagesSouscription.TypePiece;

/**
 * Pièces justificatives d'un devis (P12, P31) : JPEG, PNG ou PDF de 5 Mo au plus, format vérifié
 * sur le contenu (signature du fichier), pas seulement sur l'en-tête {@code Content-Type}.
 * Seul le client propriétaire du devis dépose ou retire ; un devis payé ne change plus, un devis
 * expiré n'accepte plus de nouvelle pièce.
 */
@Service
class ServicePieces {

    static final int TAILLE_MAX = 5 * 1024 * 1024;
    static final String JPEG = "image/jpeg";
    static final String PNG = "image/png";
    static final String PDF = "application/pdf";
    static final Set<String> FORMATS = Set.of(JPEG, PNG, PDF);

    private static final byte[] SIGNATURE_JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final byte[] SIGNATURE_PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
    private static final byte[] SIGNATURE_PDF = {'%', 'P', 'D', 'F', '-'};

    private final ServiceDevis devis;
    private final DevisJdbc devisJdbc;
    private final JdbcClient jdbc;
    private final StockageObjets stockage;
    private final Horloge horloge;
    private final JournalAudit journal;

    ServicePieces(ServiceDevis devis, DevisJdbc devisJdbc, JdbcClient jdbc, StockageObjets stockage, Horloge horloge,
                  JournalAudit journal) {
        this.devis = devis;
        this.devisJdbc = devisJdbc;
        this.jdbc = jdbc;
        this.stockage = stockage;
        this.horloge = horloge;
        this.journal = journal;
    }

    @Transactional
    void deposer(UUID devisId, TypePiece type, byte[] contenu, String typeContenu) {
        var client = devis.client();
        var d = modifiable(devisId, client.compteId());
        if (!d.valideJusquA().isAfter(horloge.maintenant())) {
            throw new ErreurMetier(CodeErreur.DEVIS_EXPIRE, "Ce devis a expiré : refaites le calcul du prix.");
        }
        var format = typeContenu == null ? "" : typeContenu.split(";")[0].strip().toLowerCase(java.util.Locale.ROOT);
        if (!FORMATS.contains(format) || !signatureConforme(format, contenu)) {
            throw new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE, "Formats acceptés : photo JPEG ou PNG, ou PDF.");
        }
        if (contenu.length == 0) {
            throw new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE, "Le fichier est vide.");
        }
        if (contenu.length > TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "La pièce ne doit pas dépasser 5 Mo.");
        }
        var cle = "pieces/" + devisId + "/" + type.name();
        stockage.deposer(cle, contenu, format);
        jdbc.sql("""
                INSERT INTO souscription.piece (devis_id, type, cle_stockage, type_contenu, taille, depose_le)
                VALUES (:d, :t, :c, :f, :n, :m)
                ON CONFLICT (devis_id, type) DO UPDATE SET cle_stockage = EXCLUDED.cle_stockage,
                    type_contenu = EXCLUDED.type_contenu, taille = EXCLUDED.taille, depose_le = EXCLUDED.depose_le
                """).param("d", devisId).param("t", type.name()).param("c", cle).param("f", format).param("n", contenu.length)
                .param("m", DevisJdbc.utc(horloge.maintenant())).update();
        journal.enregistrer(EvenementAudit.succes("SOUSCRIPTION.PIECE_DEPOSEE").parActeur(client.compteId(), null)
                .surCible("devis", devisId.toString()).avecDetails(Map.of("type", type.name(), "taille", contenu.length)));
    }

    @Transactional
    void retirer(UUID devisId, TypePiece type) {
        var client = devis.client();
        modifiable(devisId, client.compteId());
        var cle = jdbc.sql("DELETE FROM souscription.piece WHERE devis_id = :d AND type = :t RETURNING cle_stockage")
                .param("d", devisId).param("t", type.name()).query(String.class).optional();
        cle.ifPresent(stockage::supprimer);
    }

    /** Devis du client (404 sinon) et pas encore payé (409 sinon). */
    private DevisJdbc.Ligne modifiable(UUID devisId, UUID client) {
        var d = devisJdbc.duClient(devisId, client)
                .orElseThrow(() -> new ErreurMetier(CodeErreur.RESSOURCE_INTROUVABLE, "Devis introuvable."));
        if (d.contratId() != null) {
            throw new ErreurMetier(CodeErreur.PAIEMENT_DEJA_CONFIRME, "Ce devis est déjà payé : les pièces ne changent plus.");
        }
        return d;
    }

    static boolean signatureConforme(String format, byte[] contenu) {
        var signature = switch (format) {
            case JPEG -> SIGNATURE_JPEG;
            case PNG -> SIGNATURE_PNG;
            case PDF -> SIGNATURE_PDF;
            default -> null;
        };
        return signature != null && contenu.length >= signature.length
                && Arrays.equals(contenu, 0, signature.length, signature, 0, signature.length);
    }
}
