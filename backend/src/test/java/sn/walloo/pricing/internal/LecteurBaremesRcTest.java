package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import sn.walloo.common.api.ChargeurJsonc;
import sn.walloo.pricing.api.Energie;

/** Contrôle d'un fichier de barème RC : grille complète, et chaque anomalie signalée. */
class LecteurBaremesRcTest {

    private final LecteurBaremesRc lecteur = new LecteurBaremesRc(new ChargeurJsonc());

    private static String ligne(String compagnie, String garantie, String energie, String cv, String remorque, String tarif) {
        return "{\"compagnie\":" + compagnie + ",\"garantie\":" + garantie + ",\"param1\":" + energie
                + ",\"param2\":" + cv + ",\"param3\":" + remorque + (tarif == null ? "" : ",\"tarif\":" + tarif) + "}";
    }

    private static String q(String s) {
        return "\"" + s + "\"";
    }

    @Test
    void grilleComplete_500LignesTriees() {
        var lignes = new ArrayList<String>();
        for (var energie : Energie.values()) {
            for (int cv = 50; cv >= 1; cv--) {
                for (var remorque : new String[] {"O", "N"}) {
                    lignes.add(ligne(q("AXA"), q("AXA-RC"), q(energie.libelleBareme()), q(" " + cv + " "), q(remorque), String.valueOf(10_000 + cv)));
                }
            }
        }
        var lu = lecteur.lireTexte("tarif_auto_rc_axa.json", "// barème de test\n[" + String.join(",", lignes) + "]");
        assertThat(lu).hasSize(500);
        assertThat(lu.getFirst()).isEqualTo(new LecteurBaremesRc.Ligne("AXA", "CAT1", Energie.ESSENCE, 1, false, 10_001, "tarif_auto_rc_axa.json"));
        assertThat(lu.get(1).remorque()).isTrue();
    }

    @Test
    void anomalies_toutesSignaleesEnUneFois() {
        var texte = "[" + String.join(",",
                ligne("null", q("AXA-RC"), q("ESSENCE"), q("1"), q("N"), "1000"),
                ligne(q("AXA"), q("AXA-VOL"), q("GPL"), q("abc"), q("X"), null),
                ligne(q("AXA"), q("AXA-RC"), q("ESSENCE"), q("1"), q("N"), "1000"),
                ligne(q("AXA"), q("AXA-RC"), q("ESSENCE"), q("1"), q("N"), "1200"),
                ligne(q("AXA"), q("AXA-RC"), q("DIESEL"), q("60"), q("O"), "0"),
                ligne(q("AXA"), q("AXA-RC"), q("DIESEL"), "2", q("O"), "1.5")) + "]";
        assertThatThrownBy(() -> lecteur.lireTexte("rc.json", texte))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageStartingWith("Barèmes RC invalides (12 anomalie(s)) :")
                .hasMessageContainingAll(
                        "rc.json[0] : compagnie absente",
                        "rc.json[1] : garantie « AXA-VOL » au lieu de AXA-RC",
                        "rc.json[1] : énergie inconnue « GPL »",
                        "rc.json[1] : puissance « abc » hors 1 à 50",
                        "rc.json[1] : remorque « X » au lieu de O ou N",
                        "rc.json[1] : tarif absent, non entier ou négatif",
                        "rc.json[4] : puissance « 60 » hors 1 à 50",
                        "rc.json[4] : tarif absent, non entier ou négatif",
                        "rc.json[5] : puissance « null » hors 1 à 50",
                        "rc.json[5] : tarif absent, non entier ou négatif",
                        "ligne en double : AXA/CAT1/ESSENCE/1/false",
                        "barème AXA/CAT1 : 2 lignes au lieu de 500");
    }

    @Test
    void unObjetAuLieuDUnTableau() {
        assertThatThrownBy(() -> lecteur.lireTexte("rc.json", "{}"))
                .hasMessageContaining("rc.json : un tableau est attendu");
    }
}
