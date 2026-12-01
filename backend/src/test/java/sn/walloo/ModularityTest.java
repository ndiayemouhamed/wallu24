package sn.walloo;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

/** Fait échouer le build si un module dépend de l'intérieur d'un autre module. */
class ModularityTest {

    private final ApplicationModules modules = ApplicationModules.of(WallooApplication.class);

    @Test
    void lesModulesRespectentLeursFrontieres() {
        modules.verify();
    }

    @Test
    void lesModulesAttendusSontDetectes() {
        var noms = modules.stream().map(m -> m.getIdentifier().toString()).sorted().toList();
        org.assertj.core.api.Assertions.assertThat(noms)
                .containsExactly("catalogue", "common", "contenu", "iam", "organisation", "paiement", "pricing", "simulation", "souscription", "statistique");
    }

    @Test
    void aucunTypePublicDansLePackageDeBaseDUnModule() {
        // Le package de base d'un module serait exposé implicitement : on n'y met rien de public.
        var classes = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("sn.walloo");
        var dansUnPackageDeBase = DescribedPredicate.describe("dans le package de base d'un module",
                (JavaClass c) -> c.getPackageName().matches("sn\\.walloo\\.[^.]+"));
        noClasses().that(dansUnPackageDeBase)
                .and().doNotHaveSimpleName("package-info")
                .should().bePublic()
                .allowEmptyShould(true)
                .check(classes);
    }
}
