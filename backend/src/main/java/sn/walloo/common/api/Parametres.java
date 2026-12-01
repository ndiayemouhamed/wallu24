package sn.walloo.common.api;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Paramètres de la plateforme modifiables dans le back office (BO-T6), lus à chaque usage : une
 * modification s'applique sans redémarrage. Une clé absente prend la valeur par défaut de son
 * lecteur. Clés :
 * <ul>
 *   <li>{@value #FRAIS_OPERATION_DEFAUT} : taux des frais d'opération sans opérateur (P27), « 5.00 » ;</li>
 *   <li>{@value #VALIDITE_DEVIS_MINUTES} : durée de validité d'un devis (P6), 30 ;</li>
 *   <li>{@value #CONSERVATION_DEVIS_JOURS} : durée d'affichage des devis enregistrés (P18), 15 ;</li>
 *   <li>{@value #MOYENS_PAIEMENT} : moyens de paiement autorisés, séparés par des virgules (P3) ;</li>
 *   <li>{@value #PREFIXE_PIECES} suivi du code produit (« AXA-AUTO ») : pièces exigées (P12).</li>
 * </ul>
 */
public interface Parametres {

    String FRAIS_OPERATION_DEFAUT = "organisation.frais-operation-defaut";
    String VALIDITE_DEVIS_MINUTES = "souscription.validite-devis-minutes";
    String CONSERVATION_DEVIS_JOURS = "souscription.conservation-devis-jours";
    String MOYENS_PAIEMENT = "paiement.moyens";
    String PREFIXE_PIECES = "souscription.pieces.";

    record Valeur(String valeur, Instant modifieLe, UUID modifiePar) {}

    Optional<Valeur> lire(String cle);

    /** Crée ou remplace la valeur. */
    void ecrire(String cle, String valeur, UUID auteur);

    default String texte(String cle, String defaut) {
        return lire(cle).map(Valeur::valeur).orElse(defaut);
    }

    default int entier(String cle, int defaut) {
        return lire(cle).map(v -> Integer.parseInt(v.valeur())).orElse(defaut);
    }
}
