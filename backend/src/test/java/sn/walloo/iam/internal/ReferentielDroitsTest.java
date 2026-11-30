package sn.walloo.iam.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;

/**
 * Critère de sortie T4 : le contrôle détecte les défauts de docs/rbac/ tels que reçus,
 * et le référentiel corrigé (R2, R5 à R9, R13) est cohérent : 9 profils, 44 rôles, 136 permissions.
 */
class ReferentielDroitsTest {

    private final LecteurReferentielDroits lecteur = new LecteurReferentielDroits(new ChargeurJsonc());

    @Test
    void lesSourcesBrutesOntExactementLesDefautsConnus() {
        var brut = lecteur.lire();

        assertThat(brut.profils()).hasSize(9);
        assertThat(brut.roles()).hasSize(42);
        assertThat(brut.permissions()).hasSize(135);
        assertThat(ControleIntegriteDroits.anomalies(brut)).containsExactlyInAnyOrder(
                "profil CLIENT : rôle inconnu(e) ANALYSE_ClIENT",              // R2
                "rôle ANALYSE_CLIENT : attribué à aucun profil",               // R2
                "rôle PILOTER_DEMANDES_SERVICES : attribué à aucun profil",    // R5
                "permission 21c2 : présente dans aucun rôle",                  // R6
                "permission 21c5 : présente dans aucun rôle",                  // R6
                "permission 21c6 : présente dans aucun rôle");                 // R6
    }

    @Test
    void leReferentielCorrigeEstCoherent() {
        var ref = SynchronisationDroits.referentielCorrige(lecteur);

        assertThat(ref.profils()).hasSize(9);
        assertThat(ref.roles()).hasSize(44);
        assertThat(ref.permissions()).hasSize(136);
        assertThat(ControleIntegriteDroits.anomalies(ref)).isEmpty();
    }

    @Test
    void lesCorrectionsSontIdempotentes() {
        var une = CorrectionsDroits.appliquer(lecteur.lire());
        assertThat(CorrectionsDroits.appliquer(une)).isEqualTo(une);
    }

    @Test
    void r2_leClientALeRoleAnalyseClient() {
        assertThat(roles(corrige(), "CLIENT")).contains("ANALYSE_CLIENT").doesNotContain("ANALYSE_ClIENT");
    }

    @Test
    void r3_lesRolesContratClientEtBackOfficeRestentDistincts() {
        var ref = corrige();
        assertThat(roles(ref, "CLIENT")).contains("PILOTER_CONTRAT", "OP_CONTRAT")
                .doesNotContain("PILOTER_CONTRATS", "PILOTER_OP_CONTRATS");
        for (var profil : List.of("ADMIN_OPERATEUR", "GESTIONNAIRE_OPERATEUR", "ADMIN_PLATEFORME")) {
            assertThat(roles(ref, profil)).as(profil).contains("PILOTER_CONTRATS", "PILOTER_OP_CONTRATS")
                    .doesNotContain("PILOTER_CONTRAT", "OP_CONTRAT");
        }
        assertThat(permissions(ref, "PILOTER_CONTRAT")).doesNotContainAnyElementsOf(permissions(ref, "PILOTER_CONTRATS"));
    }

    @Test
    void r5_lesProfilsOperateurPilotentLesDemandesDeService() {
        var ref = corrige();
        for (var profil : List.of("ADMIN_OPERATEUR", "GESTIONNAIRE_OPERATEUR", "ADMIN_PLATEFORME")) {
            assertThat(roles(ref, profil)).as(profil).contains("PILOTER_DEMANDES_SERVICES");
        }
    }

    @Test
    void r6_laCommunicationReseauALesTroisPermissionsOrphelines() {
        var ref = corrige();
        for (var role : List.of("COMMUNICATION_VENDEUR", "COMMUNICATION_GERANT", "COMMUNICATION_MANAGER_RESEAU")) {
            assertThat(permissions(ref, role)).as(role).contains("21c2", "21c5", "21c6");
        }
    }

    @Test
    void r7_le32cNEstPlusDansLesDemandesDeService() {
        assertThat(permissions(corrige(), "DEMANDE_SERVICE")).doesNotContain("32c");
    }

    @Test
    void r13_leCompteCreditEstScindeEntreClientEtReseau() {
        var ref = corrige();
        assertThat(ref.role("COMPTE_CREDIT")).isEmpty();
        assertThat(permissions(ref, CorrectionsDroits.ROLE_CREDIT_CLIENT)).containsExactlyInAnyOrder("17q", "18c", "18q");
        assertThat(permissions(ref, CorrectionsDroits.ROLE_CREDIT_RESEAU)).containsExactlyInAnyOrder("29q", "18c", "18q", "32c");
        assertThat(roles(ref, "CLIENT")).contains(CorrectionsDroits.ROLE_CREDIT_CLIENT)
                .doesNotContain(CorrectionsDroits.ROLE_CREDIT_RESEAU);
        for (var profil : List.of("VENDEUR", "GERANT", "MANAGER_RESEAU")) {
            assertThat(roles(ref, profil)).as(profil).contains(CorrectionsDroits.ROLE_CREDIT_RESEAU)
                    .doesNotContain(CorrectionsDroits.ROLE_CREDIT_CLIENT);
        }
    }

    @Test
    void r8_lAdminPlateformeAdministreLesLanguesSansLaPermissionLangueUtilisateur() {
        var ref = corrige();
        assertThat(ref.contientPermission(CorrectionsDroits.PERMISSION_LANGUES)).isTrue();
        assertThat(permissions(ref, "ADMINISTRATION_COMPTES_ADMIN_PL"))
                .contains(CorrectionsDroits.PERMISSION_LANGUES).doesNotContain("03q");
        assertThat(permissions(ref, "MANAGER_CONNEXION")).contains("03q");
    }

    @Test
    void r9_lesProfilsReseauNeModifientQueLeurCompteVendeur() {
        var ref = corrige();
        assertThat(permissions(ref, CorrectionsDroits.ROLE_COMPTE_VENDEUR)).containsExactly("06v");
        for (var profil : List.of("VENDEUR", "GERANT", "MANAGER_RESEAU")) {
            assertThat(roles(ref, profil)).as(profil)
                    .contains(CorrectionsDroits.ROLE_COMPTE_VENDEUR)
                    .doesNotContain("ADMINISTRATION_COMPTE_UTILISATEUR");
        }
        assertThat(roles(ref, "CLIENT")).contains("ADMINISTRATION_COMPTE_UTILISATEUR");
    }

    private ReferentielDroits corrige() {
        return SynchronisationDroits.referentielCorrige(lecteur);
    }

    private static List<String> roles(ReferentielDroits ref, String profil) {
        return ref.profil(profil).orElseThrow().roles();
    }

    private static List<String> permissions(ReferentielDroits ref, String role) {
        return ref.role(role).orElseThrow().permissions();
    }
}
