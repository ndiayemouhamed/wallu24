package sn.walloo.organisation.internal;

import java.util.Arrays;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.walloo.common.api.CodeErreur;
import sn.walloo.common.api.ErreurMetier;
import sn.walloo.common.api.Horloge;
import sn.walloo.common.api.StockageObjets;
import sn.walloo.organisation.internal.OrganisationJdbc.Logo;
import sn.walloo.organisation.internal.OrganisationJdbc.Table;

/**
 * Logos des opérateurs et réseaux (O7) : PNG, JPEG ou SVG, 1 Mo au plus.
 *
 * <p>Le format réel est vérifié sur le contenu (signature PNG ou JPEG, analyse XML pour SVG) :
 * un fichier qui ne correspond pas au {@code Content-Type} annoncé est refusé ({@code 415}).
 * Un SVG est assaini ({@link NettoyeurSvg}). Chaque dépôt crée un nouvel objet ; l'ancien est
 * supprimé après la mise à jour en base.
 */
@Service
class ServiceLogos {

    static final int TAILLE_MAX = 1024 * 1024;
    static final String PNG = "image/png";
    static final String JPEG = "image/jpeg";
    static final String SVG = "image/svg+xml";

    private static final byte[] SIGNATURE_PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    private static final byte[] SIGNATURE_JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};

    private final ServiceOrganisation organisation;
    private final OrganisationJdbc jdbc;
    private final StockageObjets stockage;
    private final Horloge horloge;

    ServiceLogos(ServiceOrganisation organisation, OrganisationJdbc jdbc, StockageObjets stockage, Horloge horloge) {
        this.organisation = organisation;
        this.jdbc = jdbc;
        this.stockage = stockage;
        this.horloge = horloge;
    }

    record Image(byte[] contenu, String type) {}

    Optional<Image> lire(Table table, UUID id) {
        var logo = logoActuel(table, id, false);
        return logo.flatMap(l -> stockage.lire(l.cle())).map(o -> new Image(o.contenu(), logo.get().type()));
    }

    @Transactional
    void deposer(Table table, UUID id, byte[] contenu, String typeAnnonce) {
        logoActuel(table, id, true);   // droits et existence
        var image = valider(contenu, typeAnnonce);
        var cle = "logos/" + (table == Table.OPERATEUR ? "operateurs/" : "reseaux/") + id + "/" + UUID.randomUUID();
        stockage.deposer(cle, image.contenu(), image.type());
        var ancien = jdbc.remplacerLogo(table, id, new Logo(cle, image.type()), horloge.maintenant());
        ancien.ifPresent(l -> stockage.supprimer(l.cle()));
        organisation.auditerLogo(table, id, "DEPOSE");
    }

    @Transactional
    void supprimer(Table table, UUID id) {
        logoActuel(table, id, true);
        var ancien = jdbc.remplacerLogo(table, id, null, horloge.maintenant());
        ancien.ifPresent(l -> {
            stockage.supprimer(l.cle());
            organisation.auditerLogo(table, id, "SUPPRIME");
        });
    }

    /** Contrôle des droits (via le service d'organisation) et logo actuel. */
    private Optional<Logo> logoActuel(Table table, UUID id, boolean ecriture) {
        if (table == Table.OPERATEUR) {
            var o = organisation.operateurPourLogo(id, ecriture);
            return o.logoCle() == null ? Optional.empty() : Optional.of(new Logo(o.logoCle(), o.logoType()));
        }
        var r = organisation.reseauPourLogo(id, ecriture);
        return r.logoCle() == null ? Optional.empty() : Optional.of(new Logo(r.logoCle(), r.logoType()));
    }

    static Image valider(byte[] contenu, String typeAnnonce) {
        if (contenu.length > TAILLE_MAX) {
            throw new ErreurMetier(CodeErreur.FICHIER_TROP_VOLUMINEUX, "Le logo ne doit pas dépasser 1 Mo.");
        }
        if (contenu.length == 0) {
            throw formatRefuse();
        }
        var type = typeAnnonce == null ? "" : typeAnnonce.split(";")[0].strip().toLowerCase(java.util.Locale.ROOT);
        return switch (type) {
            case PNG -> commencePar(contenu, SIGNATURE_PNG) ? new Image(contenu, PNG) : refuser();
            case JPEG -> commencePar(contenu, SIGNATURE_JPEG) ? new Image(contenu, JPEG) : refuser();
            case SVG -> {
                try {
                    yield new Image(NettoyeurSvg.nettoyer(contenu), SVG);
                } catch (NettoyeurSvg.SvgInvalide e) {
                    throw formatRefuse();
                }
            }
            default -> refuser();
        };
    }

    private static boolean commencePar(byte[] contenu, byte[] signature) {
        return contenu.length >= signature.length && Arrays.equals(contenu, 0, signature.length, signature, 0, signature.length);
    }

    private static Image refuser() {
        throw formatRefuse();
    }

    private static ErreurMetier formatRefuse() {
        return new ErreurMetier(CodeErreur.TYPE_MEDIA_NON_SUPPORTE,
                "Le logo doit être une image PNG, JPEG ou SVG valide, conforme au type annoncé.");
    }
}
