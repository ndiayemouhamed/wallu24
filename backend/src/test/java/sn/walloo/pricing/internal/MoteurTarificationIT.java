package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import sn.walloo.pricing.api.BaremesRc;
import sn.walloo.pricing.api.Energie;
import sn.walloo.pricing.api.Engin;
import sn.walloo.pricing.api.MoteurTarification;
import sn.walloo.pricing.api.MoteurTarification.Ligne;
import sn.walloo.pricing.api.MoteurTarification.Statut;
import sn.walloo.pricing.api.MoteurTarification.Vehicule;
import sn.walloo.support.PostgresTestcontainer;

/** Critère de sortie T9 : RC par barème + garanties par règle + prorata + frais de la compagnie. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "walloo.securite.administrateur-initial.login=admin.initial",
        "walloo.securite.administrateur-initial.mot-de-passe=Mot-de-passe-initial-1"})
@Import(PostgresTestcontainer.class)
class MoteurTarificationIT {

    private static final Vehicule VEHICULE = new Vehicule("CAT1", Energie.ESSENCE, 8, false, 9_000_000, 6_000_000);

    @Autowired MoteurTarification moteur;
    @Autowired BaremesRc baremes;
    @Autowired JdbcClient jdbc;

    @AfterEach
    void nettoyer() {
        jdbc.sql("DELETE FROM pricing.frais_compagnie WHERE compagnie = 'TEST'").update();
    }

    @Test
    void offreAnnuelleAvecLesFraisDeDemonstration() {
        var rc = baremes.primeAnnuelle("AXA", "CAT1", Energie.ESSENCE, 8, false).getAsInt();

        var r = moteur.calculer("AXA", VEHICULE, List.of("RC", "VOL", "INC", "BDG", "ASR", "PJ"), 12);

        assertThat(r.lignes()).containsExactly(
                new Ligne("RC", Statut.CALCULEE, (long) rc),
                new Ligne("VOL", Statut.CALCULEE, 12_600L),     // 0,21 % de 6 M
                new Ligne("INC", Statut.CALCULEE, 22_200L),     // 0,37 % de 6 M
                new Ligne("BDG", Statut.CALCULEE, 15_000L),     // 8 CV
                new Ligne("ASR", Statut.CALCULEE, 30_000L),     // 3 % de 1 M (plafond)
                new Ligne("PJ", Statut.CALCULEE, 4_800L));
        long garanties = rc + 12_600 + 22_200 + 15_000 + 30_000 + 4_800;
        assertThat(r.totalGaranties()).isEqualTo(garanties);

        // Frais de démonstration AXA (frais_compagnies.json) : coût d'acte 15 000, taxe 10 % (CUMUL), FGA 2,5 % (RC).
        long taxe = pourcent(garanties + 15_000, "10");
        long fga = pourcent(rc, "2.5");
        assertThat(r.frais()).extracting(MoteurTarification.Frais::code).containsExactly("COUT_ACTE", "TAXE_ENREGISTREMENT", "FGA");
        assertThat(r.frais()).extracting(MoteurTarification.Frais::montant).containsExactly(15_000L, taxe, fga);
        assertThat(r.total()).isEqualTo(garanties + 15_000 + taxe + fga);
    }

    @Test
    void prorataSurSixMois() {
        var annuel = moteur.calculer("AXA", VEHICULE, List.of("RC", "VOL"), 12);
        var semestre = moteur.calculer("AXA", VEHICULE, List.of("RC", "VOL"), 6);

        assertThat(semestre.lignes().get(1).montant()).isEqualTo(6_300L);
        assertThat(semestre.lignes().get(0).montant()).isEqualTo(Math.round(annuel.lignes().get(0).montant() / 2.0));
    }

    @Test
    void sansBaremeNiRegleLaLigneEstNonDisponible() {
        var r = moteur.calculer("INCONNUE", VEHICULE, List.of("RC", "VOL"), 12);
        assertThat(r.lignes().get(0)).isEqualTo(new Ligne("RC", Statut.NON_DISPONIBLE, null));
        assertThat(r.lignes().get(1).statut()).isEqualTo(Statut.CALCULEE);

        var cat5 = moteur.calculer("AXA", new Vehicule("CAT5", Energie.ESSENCE, 1, false, 500_000, 400_000),
                List.of("BDG", "PJ"), 12);
        assertThat(cat5.lignes()).extracting(Ligne::statut).containsExactly(Statut.NON_DISPONIBLE, Statut.CALCULEE);
        assertThat(cat5.totalGaranties()).isEqualTo(6_000);
    }

    /** Moto (catégorie 5) : RC par engin et tranche de cylindrée, compagnie fictive TERANGA. */
    @Test
    void motoParTrancheDeCylindree() {
        assertThat(baremes.primeAnnuelleMoto("TERANGA", Engin.MOTO, 50).getAsInt()).isEqualTo(18_000);
        assertThat(baremes.primeAnnuelleMoto("TERANGA", Engin.MOTO, 51).getAsInt()).isEqualTo(26_000);
        assertThat(baremes.primeAnnuelleMoto("TERANGA", Engin.MOTO, 1_200).getAsInt()).isEqualTo(52_000);
        assertThat(baremes.primeAnnuelleMoto("TERANGA", Engin.TRIPORTEUR, 125).getAsInt()).isEqualTo(42_000);
        assertThat(baremes.primeAnnuelleMoto("AXA", Engin.MOTO, 125)).isEmpty();
        assertThat(baremes.categorieCouverte("CAT5")).isTrue();
        assertThat(baremes.compagnieCouvre("TERANGA", "CAT5")).isTrue();
        assertThat(baremes.compagnieCouvre("TERANGA", "CAT1")).isFalse();
        assertThat(baremes.compagnieCouvre("AXA", "CAT5")).isFalse();

        var moto = new Vehicule("CAT5", Energie.ESSENCE, 1, false, 0, 0, Engin.MOTO, 125);
        var r = moteur.calculer("TERANGA", moto, List.of("RC", "PJ", "IA"), 3);

        assertThat(r.lignes()).extracting(Ligne::montant).containsExactly(6_500L, 1_500L, 1_000L);
        assertThat(r.totalGaranties()).isEqualTo(9_000);
        // Coût d'acte 1 000 ; taxe 10 % de (9 000 + 1 000) ; FGA 2,5 % de la RC (162,5 → 163).
        assertThat(r.frais()).extracting(MoteurTarification.Frais::montant).containsExactly(1_000L, 1_000L, 163L);
        assertThat(r.total()).isEqualTo(11_163);

        var sansCylindree = new Vehicule("CAT5", Energie.ESSENCE, 1, false, 0, 0, Engin.MOTO, null);
        assertThat(moteur.calculer("TERANGA", sansCylindree, List.of("RC"), 12).lignes().getFirst().statut())
                .isEqualTo(Statut.NON_DISPONIBLE);
    }

    @Test
    void fraisParametresPourLaCompagnie() {
        jdbc.sql("""
                INSERT INTO pricing.frais_compagnie (compagnie, ordre, code, libelle, type, taux_pourcent, base, montant) VALUES
                ('TEST', 1, 'COUT_ACTE', 'Coût d''acte', 'MONTANT', NULL, NULL, 15000),
                ('TEST', 2, 'TAXE', 'Taxes d''enregistrement', 'TAUX', 10, 'CUMUL', NULL),
                ('TEST', 3, 'FGA', 'Fonds de garantie automobile', 'TAUX', 2.5, 'RC', NULL)
                """).update();

        var r = moteur.calculer("TEST", VEHICULE, List.of("VOL", "PJ"), 12);

        // RC non disponible (pas de barème TEST) : FGA sur une RC nulle = 0.
        assertThat(r.totalGaranties()).isEqualTo(17_400);
        assertThat(r.frais()).extracting(MoteurTarification.Frais::code).containsExactly("COUT_ACTE", "TAXE", "FGA");
        assertThat(r.frais()).extracting(MoteurTarification.Frais::montant).containsExactly(15_000L, 3_240L, 0L);
        assertThat(r.totalFrais()).isEqualTo(18_240);
        assertThat(r.total()).isEqualTo(35_640);
    }

    /** base × taux / 100, arrondi HALF_UP à l'entier, comme le moteur. */
    private static long pourcent(long base, String taux) {
        return new java.math.BigDecimal(taux).multiply(java.math.BigDecimal.valueOf(base))
                .divide(java.math.BigDecimal.valueOf(100), 0, java.math.RoundingMode.HALF_UP).longValueExact();
    }
}
