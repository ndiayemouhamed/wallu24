package sn.walloo.iam.api;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Comptes du back office (BO-T10), pour le module organisation qui en contrôle la portée
 * (opérateur) et les profils attribuables. Mot de passe provisoire tiré au hasard, rendu une
 * seule fois ; sa réinitialisation et la désactivation ferment les sessions ouvertes.
 */
public interface AdministrationComptes {

    record CompteBackOffice(UUID id, String login, String nom, String email, UUID operateurId, List<String> profils,
                            boolean actif, Instant creeLe) {}

    record CompteCree(CompteBackOffice compte, String motDePasseProvisoire) {}

    record PageComptes(List<CompteBackOffice> contenu, long total) {}

    /** @param operateurId filtre ; {@code tous} pour la plateforme (operateurId ignoré) */
    PageComptes lister(boolean tous, UUID operateurId, String recherche, int page, int taille);

    Optional<CompteBackOffice> lire(UUID id);

    boolean loginPris(String login);

    CompteCree creer(UUID operateurId, String login, String nom, String email, String profil, UUID auteur);

    CompteBackOffice modifier(UUID id, String nom, String email, String profil, boolean actif, UUID auteur);

    String reinitialiserMotDePasse(UUID id, UUID auteur);
}
