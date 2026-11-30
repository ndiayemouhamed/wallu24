package sn.walloo.common.api;

import java.util.Optional;

/**
 * Stockage de fichiers binaires (logos, plus tard documents), adressés par une clé.
 * Implémentations : compatible S3 ({@code walloo.stockage.type: s3}) ou en mémoire
 * ({@code memoire}, poste de développement et tests ; contenu perdu au redémarrage).
 */
public interface StockageObjets {

    record Objet(byte[] contenu, String typeContenu) {}

    /** Crée ou remplace l'objet. */
    void deposer(String cle, byte[] contenu, String typeContenu);

    Optional<Objet> lire(String cle);

    /** Sans effet si l'objet n'existe pas. */
    void supprimer(String cle);
}
