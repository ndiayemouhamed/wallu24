package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Engin;

/** docs/tarification/tarif_moto_rc_*.json : barèmes moto par tranche de cylindrée (décision du 05/12/2026). */
class LecteurBaremesMotoTest {

    private final LecteurBaremesMoto lecteur = new LecteurBaremesMoto(new ChargeurJsonc());

    @Test
    void lesBaremesDeDemonstrationCouvrentLesDeuxEnginsEnQuatreTranches() {
        var lignes = lecteur.lire();

        assertThat(lignes).hasSize(24);   // 3 compagnies × 2 engins × 4 tranches (montants fictifs)
        assertThat(lignes).extracting(LecteurBaremesMoto.Ligne::compagnie).containsOnly("ALLIANZ", "AXA", "NSIA");
        assertThat(lignes).filteredOn(l -> l.compagnie().equals("NSIA") && l.engin() == Engin.MOTO)
                .extracting(LecteurBaremesMoto.Ligne::cylindreeMin, LecteurBaremesMoto.Ligne::cylindreeMax)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(1, 50), org.assertj.core.groups.Tuple.tuple(51, 125),
                        org.assertj.core.groups.Tuple.tuple(126, 400), org.assertj.core.groups.Tuple.tuple(401, null));
    }

    @Test
    void unTrouOuUneDerniereTrancheBorneeSontRefuses() {
        var trou = """
                [ { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 1, "cylindreeMax": 50, "tarif": 1000 },
                  { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 60, "tarif": 2000 } ]""";
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", trou)).hasMessageContaining("à partir de 60 cm³ au lieu de 51");

        var bornee = """
                [ { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 1, "cylindreeMax": 50, "tarif": 1000 } ]""";
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", bornee)).hasMessageContaining("dernière tranche doit être sans limite");

        var engin = """
                [ { "compagnie": "X", "engin": "VELO", "cylindreeMin": 1, "tarif": 1000 } ]""";
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", engin)).hasMessageContaining("engin « VELO »");
    }

    @Test
    void chaqueChampInvalideEstSignale() {
        var texte = """
                [ { "engin": "MOTO", "cylindreeMin": 1, "tarif": 1000 },
                  { "compagnie": "X", "cylindreeMin": 0, "cylindreeMax": "cent", "tarif": -1 },
                  { "compagnie": "X", "engin": "TRIPORTEUR", "cylindreeMin": 200, "cylindreeMax": 100, "tarif": 1.5 } ]""";
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", texte))
                .hasMessageStartingWith("Barèmes RC moto invalides (7 anomalie(s)) :")
                .hasMessageContainingAll(
                        "x.json[0] : compagnie absente",
                        "x.json[1] : engin « null » au lieu de MOTO ou TRIPORTEUR",
                        "x.json[1] : cylindreeMin absente ou inférieure à 1",
                        "x.json[1] : cylindreeMax invalide",
                        "x.json[1] : tarif absent, non entier ou négatif",
                        "x.json[2] : cylindreeMax invalide",
                        "x.json[2] : tarif absent, non entier ou négatif");
    }

    @Test
    void uneTrancheSansLimiteAvantLaDerniere_ouUnObjet() {
        var ouverte = """
                [ { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 1, "tarif": 1000 },
                  { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 2, "tarif": 2000 } ]""";
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", ouverte)).hasMessageContaining("seule la dernière tranche peut être sans limite");
        assertThatThrownBy(() -> lecteur.lireTexte("x.json", "{}")).hasMessageContaining("x.json : un tableau est attendu");
    }

    @Test
    void deuxEnginsTriesEtComplets() {
        var texte = """
                [ { "compagnie": "X", "engin": "TRIPORTEUR", "cylindreeMin": 1, "tarif": 3000 },
                  { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 126, "tarif": 2000 },
                  { "compagnie": "X", "engin": "MOTO", "cylindreeMin": 1, "cylindreeMax": 125, "tarif": 1000 } ]""";
        assertThat(lecteur.lireTexte("x.json", texte)).containsExactly(
                new LecteurBaremesMoto.Ligne("X", Engin.MOTO, 1, 125, 1000, "x.json"),
                new LecteurBaremesMoto.Ligne("X", Engin.MOTO, 126, null, 2000, "x.json"),
                new LecteurBaremesMoto.Ligne("X", Engin.TRIPORTEUR, 1, null, 3000, "x.json"));
    }
}
