package sn.walloo.iam.internal;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Cohérence interne du référentiel des droits. Ne corrige rien : liste les anomalies.
 *
 * <p>Règles : codes uniques ; toute référence (rôle → permission, profil → rôle) existe et
 * n'est pas répétée ; tout rôle sert au moins à un profil ; toute permission sert au moins
 * à un rôle. Un référentiel avec anomalie n'est jamais chargé en base.
 */
final class ControleIntegriteDroits {

    private ControleIntegriteDroits() {}

    static List<String> anomalies(ReferentielDroits ref) {
        var anomalies = new ArrayList<String>();
        doublons(ref.permissions(), ReferentielDroits.Permission::code, "permission", anomalies);
        doublons(ref.roles(), ReferentielDroits.Role::code, "rôle", anomalies);
        doublons(ref.profils(), ReferentielDroits.Profil::code, "profil", anomalies);

        var permissions = ref.permissions().stream().map(ReferentielDroits.Permission::code).collect(Collectors.toSet());
        var roles = ref.roles().stream().map(ReferentielDroits.Role::code).collect(Collectors.toSet());

        Set<String> permissionsUtilisees = new HashSet<>();
        for (var role : ref.roles()) {
            references(role.permissions(), permissions, "rôle " + role.code(), "permission", anomalies);
            permissionsUtilisees.addAll(role.permissions());
        }
        Set<String> rolesUtilises = new HashSet<>();
        for (var profil : ref.profils()) {
            references(profil.roles(), roles, "profil " + profil.code(), "rôle", anomalies);
            rolesUtilises.addAll(profil.roles());
        }

        ref.roles().stream().map(ReferentielDroits.Role::code).filter(r -> !rolesUtilises.contains(r)).distinct()
                .forEach(r -> anomalies.add("rôle " + r + " : attribué à aucun profil"));
        ref.permissions().stream().map(ReferentielDroits.Permission::code).filter(p -> !permissionsUtilisees.contains(p))
                .distinct().forEach(p -> anomalies.add("permission " + p + " : présente dans aucun rôle"));
        return List.copyOf(anomalies);
    }

    private static <T> void doublons(List<T> elements, Function<T, String> code, String nature, List<String> anomalies) {
        var vus = new HashSet<String>();
        elements.stream().map(code).filter(c -> !vus.add(c)).distinct()
                .forEach(c -> anomalies.add(nature + " " + c + " : code en double"));
    }

    private static void references(List<String> refs, Set<String> connus, String ou, String nature, List<String> anomalies) {
        var vus = new HashSet<String>();
        for (var r : refs) {
            if (!connus.contains(r)) {
                anomalies.add(ou + " : " + nature + " inconnu(e) " + r);
            }
            if (!vus.add(r)) {
                anomalies.add(ou + " : " + nature + " " + r + " référencé(e) deux fois");
            }
        }
    }
}
