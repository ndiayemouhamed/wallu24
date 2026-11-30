package sn.walloo.iam.internal;

import java.util.List;
import java.util.function.UnaryOperator;

/**
 * Corrections du référentiel {@code docs/rbac/} décidées par le métier (questions-ouvertes.md,
 * section « Rôles et droits »). Les fichiers sources ne sont pas modifiés ; les corrections
 * sont appliquées à la lecture, avant le contrôle d'intégrité et le chargement en base.
 *
 * <p>Chaque correction est idempotente : si la source est corrigée un jour, elle devient sans
 * effet. Si la source change au point que la cible n'existe plus, elle échoue (revoir ici).
 */
final class CorrectionsDroits {

    record Correction(String reference, String description, UnaryOperator<ReferentielDroits> application) {}

    static final String ROLE_COMPTE_VENDEUR = "ADMINISTRATION_COMPTE_VENDEUR";
    static final String PERMISSION_LANGUES = "48al";
    static final String ROLE_CREDIT_CLIENT = "COMPTE_CREDIT_CLIENT";
    static final String ROLE_CREDIT_RESEAU = "COMPTE_CREDIT_RESEAU";

    static final List<Correction> CORRECTIONS = List.of(
            new Correction("R2", "Profil CLIENT : ANALYSE_ClIENT (faute de frappe) remplacé par ANALYSE_CLIENT",
                    ref -> ref.modifierProfil("CLIENT", p -> p.remplacerRole("ANALYSE_ClIENT", "ANALYSE_CLIENT"))),

            new Correction("R5", "PILOTER_DEMANDES_SERVICES attribué aux profils opérateur et plateforme",
                    ref -> pourProfils(ref, List.of("ADMIN_OPERATEUR", "GESTIONNAIRE_OPERATEUR", "ADMIN_PLATEFORME"),
                            p -> p.avecRole("PILOTER_DEMANDES_SERVICES"))),

            new Correction("R6", "Permissions 21c2, 21c5, 21c6 rangées dans les rôles de communication réseau",
                    ref -> {
                        for (var role : List.of("COMMUNICATION_VENDEUR", "COMMUNICATION_GERANT", "COMMUNICATION_MANAGER_RESEAU")) {
                            ref = ref.modifierRole(role, r -> r.avecPermission("21c2").avecPermission("21c5").avecPermission("21c6"));
                        }
                        return ref;
                    }),

            new Correction("R7", "Permission 32c déplacée de DEMANDE_SERVICE vers COMPTE_CREDIT",
                    ref -> {
                        ref = ref.modifierRole("DEMANDE_SERVICE", r -> r.sansPermission("32c"));
                        // Après R13, COMPTE_CREDIT n'existe plus et COMPTE_CREDIT_RESEAU porte déjà 32c.
                        return ref.role("COMPTE_CREDIT").isPresent()
                                ? ref.modifierRole("COMPTE_CREDIT", r -> r.avecPermission("32c"))
                                : ref;
                    }),

            new Correction("R8", "Permission « Administrer les langues » créée ; 03q retirée de ADMINISTRATION_COMPTES_ADMIN_PL",
                    ref -> ref.ajouterPermission(new ReferentielDroits.Permission(PERMISSION_LANGUES, "Administrer les langues"))
                            .modifierRole("ADMINISTRATION_COMPTES_ADMIN_PL",
                                    r -> r.sansPermission("03q").avecPermission(PERMISSION_LANGUES))),

            new Correction("R9", "Profils réseau limités à « Modifier son compte vendeur » (rôle " + ROLE_COMPTE_VENDEUR + ")",
                    ref -> pourProfils(
                            ref.ajouterRole(new ReferentielDroits.Role(ROLE_COMPTE_VENDEUR, "Administrer son compte vendeur",
                                    ROLE_COMPTE_VENDEUR, true, List.of("06v"))),
                            List.of("VENDEUR", "GERANT", "MANAGER_RESEAU"),
                            p -> p.remplacerRole("ADMINISTRATION_COMPTE_UTILISATEUR", ROLE_COMPTE_VENDEUR)
                                    .avecRole(ROLE_COMPTE_VENDEUR))),

            new Correction("R13", "COMPTE_CREDIT scindé : " + ROLE_CREDIT_CLIENT + " pour le Client, "
                    + ROLE_CREDIT_RESEAU + " pour les profils réseau",
                    CorrectionsDroits::scinderCompteCredit));

    private CorrectionsDroits() {}

    static ReferentielDroits appliquer(ReferentielDroits ref) {
        for (var correction : CORRECTIONS) {
            ref = correction.application().apply(ref);
        }
        return ref;
    }

    /**
     * R13 : le Client ne garde que la gestion de son propre compte (17q, 18c, 18q) ; le réseau
     * garde l'administration (29q), le crédit et le débit en ligne, et le débit pour un client (32c).
     * Sans effet si COMPTE_CREDIT n'existe plus.
     */
    private static ReferentielDroits scinderCompteCredit(ReferentielDroits ref) {
        var source = ref.role("COMPTE_CREDIT");
        if (source.isEmpty()) {
            return ref;
        }
        var categorie = source.get().categorie();
        ref = ref.ajouterRole(new ReferentielDroits.Role(ROLE_CREDIT_CLIENT, "Gérer son compte de crédit (client)",
                        categorie, true, List.of("17q", "18c", "18q")))
                .ajouterRole(new ReferentielDroits.Role(ROLE_CREDIT_RESEAU, "Gérer son compte de crédit (réseau)",
                        categorie, true, List.of("29q", "18c", "18q", "32c")));
        ref = ref.modifierProfil("CLIENT", p -> p.remplacerRole("COMPTE_CREDIT", ROLE_CREDIT_CLIENT));
        ref = pourProfils(ref, List.of("VENDEUR", "GERANT", "MANAGER_RESEAU"),
                p -> p.remplacerRole("COMPTE_CREDIT", ROLE_CREDIT_RESEAU));
        return ref.retirerRole("COMPTE_CREDIT");
    }

    private static ReferentielDroits pourProfils(ReferentielDroits ref, List<String> profils,
                                                 UnaryOperator<ReferentielDroits.Profil> modification) {
        for (var profil : profils) {
            ref = ref.modifierProfil(profil, modification);
        }
        return ref;
    }
}
