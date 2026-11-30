package sn.walloo.iam.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.UnaryOperator;

/**
 * Référentiel des droits tel que lu dans {@code docs/rbac/} : permissions, rôles (ensemble de
 * permissions) et profils (ensemble de rôles). Immuable ; les corrections produisent une copie.
 *
 * <p>Les listes gardent l'ordre et les éventuels doublons des fichiers : c'est
 * {@link ControleIntegriteDroits} qui les signale, pas le constructeur.
 */
record ReferentielDroits(List<Permission> permissions, List<Role> roles, List<Profil> profils) {

    record Permission(String code, String libelle) {}

    record Role(String code, String libelle, String categorie, boolean verrouille, List<String> permissions) {
        Role {
            permissions = List.copyOf(permissions);
        }

        Role sansPermission(String permission) {
            return avecPermissions(permissions.stream().filter(p -> !p.equals(permission)).toList());
        }

        Role avecPermission(String permission) {
            if (permissions.contains(permission)) {
                return this;
            }
            var liste = new ArrayList<>(permissions);
            liste.add(permission);
            return avecPermissions(liste);
        }

        private Role avecPermissions(List<String> liste) {
            return new Role(code, libelle, categorie, verrouille, liste);
        }
    }

    record Profil(String code, String libelle, List<String> roles) {
        Profil {
            roles = List.copyOf(roles);
        }

        Profil sansRole(String role) {
            return avecRoles(roles.stream().filter(r -> !r.equals(role)).toList());
        }

        Profil avecRole(String role) {
            if (roles.contains(role)) {
                return this;
            }
            var liste = new ArrayList<>(roles);
            liste.add(role);
            return avecRoles(liste);
        }

        /** Remplace une référence de rôle en gardant sa position. */
        Profil remplacerRole(String ancien, String nouveau) {
            if (!roles.contains(ancien)) {
                return this;
            }
            var liste = roles.stream().map(r -> r.equals(ancien) ? nouveau : r).distinct().toList();
            return avecRoles(liste);
        }

        private Profil avecRoles(List<String> liste) {
            return new Profil(code, libelle, liste);
        }
    }

    ReferentielDroits {
        permissions = List.copyOf(permissions);
        roles = List.copyOf(roles);
        profils = List.copyOf(profils);
    }

    Optional<Role> role(String code) {
        return roles.stream().filter(r -> r.code().equals(code)).findFirst();
    }

    Optional<Profil> profil(String code) {
        return profils.stream().filter(p -> p.code().equals(code)).findFirst();
    }

    boolean contientPermission(String code) {
        return permissions.stream().anyMatch(p -> p.code().equals(code));
    }

    ReferentielDroits ajouterPermission(Permission permission) {
        if (contientPermission(permission.code())) {
            return this;
        }
        var liste = new ArrayList<>(permissions);
        liste.add(permission);
        return new ReferentielDroits(liste, roles, profils);
    }

    ReferentielDroits ajouterRole(Role role) {
        if (role(role.code()).isPresent()) {
            return this;
        }
        var liste = new ArrayList<>(roles);
        liste.add(role);
        return new ReferentielDroits(permissions, liste, profils);
    }

    /** Retire un rôle (sans effet s'il est déjà absent). Les profils qui le citent doivent être corrigés avant. */
    ReferentielDroits retirerRole(String code) {
        return new ReferentielDroits(permissions, roles.stream().filter(r -> !r.code().equals(code)).toList(), profils);
    }

    /** Modifie un rôle existant ; échoue s'il est absent (la source a changé : revoir la correction). */
    ReferentielDroits modifierRole(String code, UnaryOperator<Role> modification) {
        exiger(role(code).isPresent(), "rôle", code);
        var liste = roles.stream().map(r -> r.code().equals(code) ? modification.apply(r) : r).toList();
        return new ReferentielDroits(permissions, liste, profils);
    }

    /** Modifie un profil existant ; échoue s'il est absent (la source a changé : revoir la correction). */
    ReferentielDroits modifierProfil(String code, UnaryOperator<Profil> modification) {
        exiger(profil(code).isPresent(), "profil", code);
        var liste = profils.stream().map(p -> p.code().equals(code) ? modification.apply(p) : p).toList();
        return new ReferentielDroits(permissions, roles, liste);
    }

    private static void exiger(boolean present, String nature, String code) {
        if (!present) {
            throw new IllegalStateException("Correction impossible : " + nature + " " + code
                    + " absent du référentiel docs/rbac/ (la source a changé, revoir CorrectionsDroits)");
        }
    }
}
