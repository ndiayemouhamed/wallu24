package sn.walloo.pricing.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import sn.walloo.pricing.internal.CalculPrime.CapitalPlafonne;
import sn.walloo.pricing.internal.CalculPrime.MontantFixe;
import sn.walloo.pricing.internal.CalculPrime.Plages;
import sn.walloo.pricing.internal.CalculPrime.PourcentValeur;
import sn.walloo.pricing.internal.CalculPrime.Valeur;
import tools.jackson.databind.json.JsonMapper;

/** Une règle de garantie au format de regles_garanties.json (et des versions de tarif). */
class LecteurReglesGarantiesTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static CalculPrime.Regle regle(String json) {
        return LecteurReglesGaranties.regle(JSON.readTree(json.replace('\'', '"')));
    }

    @Test
    void pourcentDeLaValeurDeclareeOuNeuve() {
        var declaree = (PourcentValeur) regle("{'categorie':' CAT1 ','garantie':'VOL','methode':'POURCENT_VALEUR_DECLAREE','taux':'0.0021','minimum':1680}");
        assertThat(declaree.categorie()).isEqualTo("CAT1");
        assertThat(declaree.valeur()).isEqualTo(Valeur.DECLAREE);
        assertThat(declaree.taux()).isEqualByComparingTo("0.0021");
        assertThat(declaree.minimum()).isEqualTo(1680L);
        assertThat(declaree.maximum()).isNull();

        var neuve = (PourcentValeur) regle("{'categorie':'CAT2','garantie':'BDG','methode':'POURCENT_VALEUR_NEUVE','taux':0.5,'maximum':null}");
        assertThat(neuve.valeur()).isEqualTo(Valeur.NEUVE);
        assertThat(neuve.taux()).isEqualByComparingTo("0.5");
    }

    @Test
    void plagesDePuissance_laDerniereSansLimite() {
        var plages = (Plages) regle("{'categorie':'CAT1','garantie':'DR','methode':'PLAGES_PUISSANCE',"
                + "'plages':[{'de':1,'a':10,'montant':15000},{'de':11,'montant':25000}]}");
        assertThat(plages.plages()).containsExactly(new Plages.Plage(1, 10, 15_000), new Plages.Plage(11, null, 25_000));
    }

    @Test
    void capitalPlafonneEtMontantFixe() {
        var capital = (CapitalPlafonne) regle("{'categorie':'CAT4','garantie':'INC','methode':'POURCENT_CAPITAL_PLAFONNE',"
                + "'taux':'0.01','plafond':2000000,'partValeurDeclaree':'0.5'}");
        assertThat(capital.plafond()).isEqualTo(2_000_000L);
        assertThat(capital.partValeurDeclaree()).isEqualByComparingTo("0.5");

        var fixe = (MontantFixe) regle("{'categorie':'CAT5','garantie':'IC','methode':'MONTANT_FIXE','montant':5000}");
        assertThat(fixe.montant()).isEqualTo(5_000L);
    }

    @ParameterizedTest(name = "{1}")
    @CsvSource(delimiter = '|', quoteCharacter = '"', textBlock = """
            {'garantie':'VOL','methode':'MONTANT_FIXE','montant':1}                                  | « categorie » absent
            {'categorie':'CAT1','garantie':' ','methode':'MONTANT_FIXE','montant':1}                 | « garantie » absent
            {'categorie':'CAT6','garantie':'VOL','methode':'MONTANT_FIXE','montant':1}               | catégorie « CAT6 » hors CAT1 à CAT5
            {'categorie':'CAT1','garantie':'RC','methode':'MONTANT_FIXE','montant':1}                | la RC se tarife par barème, pas par règle
            {'categorie':'CAT1','garantie':'VOL','methode':'FORFAIT'}                                | méthode inconnue « FORFAIT »
            {'categorie':'CAT1','garantie':'VOL','methode':'MONTANT_FIXE'}                           | « montant » absent
            {'categorie':'CAT1','garantie':'VOL','methode':'MONTANT_FIXE','montant':-5}              | « montant » doit être un entier positif
            {'categorie':'CAT1','garantie':'VOL','methode':'MONTANT_FIXE','montant':1.5}             | « montant » doit être un entier positif
            {'categorie':'CAT1','garantie':'VOL','methode':'POURCENT_VALEUR_DECLAREE'}               | « taux » absent ou hors 0 à 1
            {'categorie':'CAT1','garantie':'VOL','methode':'POURCENT_VALEUR_DECLAREE','taux':'abc'}  | « taux » absent ou hors 0 à 1
            {'categorie':'CAT1','garantie':'VOL','methode':'POURCENT_VALEUR_DECLAREE','taux':'1.5'}  | « taux » absent ou hors 0 à 1
            {'categorie':'CAT1','garantie':'VOL','methode':'POURCENT_VALEUR_DECLAREE','taux':-0.1}   | « taux » absent ou hors 0 à 1
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE'}                       | « plages » absent ou vide
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE','plages':[]}           | « plages » absent ou vide
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE','plages':{}}           | « plages » absent ou vide
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE','plages':[{'de':2,'montant':1}]}  | plages non contiguës à partir de 2 CV
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE','plages':[{'de':1,'a':0,'montant':1}]}  | plage 1-0 inversée
            {'categorie':'CAT1','garantie':'VOL','methode':'PLAGES_PUISSANCE','plages':[{'de':1,'montant':1},{'de':5,'montant':2}]}  | plages non contiguës à partir de 5 CV
            """)
    void regleInvalide(String json, String message) {
        assertThatThrownBy(() -> regle(json)).isInstanceOf(IllegalArgumentException.class).hasMessage(message.strip());
    }

    @Test
    void lesReglesDuReferentielSontValides() {
        var lecteur = new LecteurReglesGaranties(new sn.walloo.common.api.ChargeurJsonc());
        assertThat(lecteur.noeuds()).isNotEmpty().hasSameSizeAs(lecteur.lire());
    }
}
