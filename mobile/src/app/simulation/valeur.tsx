import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { formulesPour } from '../../simulation/offres';
import { formaterSaisie, nombreErreurs, verifierValeurs, type ErreursVehicule, type Reponses } from '../../simulation/regles';
import { Icone } from '../../ui/Icone';
import { BarreEtapes, BoutonPrincipal, MessageErreur, Pied, Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';

function Champ({ libelle, aide, erreur, children }: { libelle: string; aide: string; erreur?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{libelle}</Texte>
      <View style={[s.champ, !!erreur && s.champErreur]}>
        {children}
        <Texte style={{ fontSize: 15, fontFamily: F.gras, color: C.gris }}>F CFA</Texte>
      </View>
      {erreur ? <MessageErreur>{erreur}</MessageErreur> : <Texte style={{ fontSize: 12, color: C.gris }}>{aide}</Texte>}
    </View>
  );
}

/**
 * Valeur de la voiture (décision du 06/12/2026, maquette Mobile-V7-Valeur) : demandée seulement quand
 * la formule ou les garanties choisies en dépendent (vol, incendie, avance sur recours), juste avant
 * les offres. La RC seule (Essentiel) n'en a pas besoin.
 */
export default function Valeur() {
  const { reponses: r, modifier } = useSimulation();
  const [erreurs, setErreurs] = useState<ErreursVehicule>({});
  const formule = formulesPour(r).find((f) => f.code === r.formule);
  const pourquoi = formule?.garanties.includes('INC')
    ? `Pour le vol et l'incendie de la formule ${formule.nom}.`
    : formule ? `Pour le vol de la formule ${formule.nom}.` : 'Pour les garanties que vous avez choisies.';

  const changer = (c: Partial<Reponses>) => {
    modifier(c);
    setErreurs((e) => { const suite = { ...e }; for (const k of Object.keys(c)) delete suite[k as keyof ErreursVehicule]; return suite; });
  };
  const voirLesOffres = () => {
    const e = verifierValeurs(r);
    setErreurs(e);
    if (nombreErreurs(e)) return;
    router.push('/simulation/offres');
  };
  const essentiel = () => { modifier({ formule: 'ESSENTIEL' }); router.replace('/simulation/offres'); };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={2} libelle="Étape 2 sur 3 : votre formule" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={s.grandPicto}><Icone nom="billet" taille={34} couleur={C.blanc} epaisseur={1.8} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Valeur de la voiture</Texte>
            <Texte style={{ fontSize: 14, color: C.gris }}>{pourquoi}</Texte>
          </View>
        </View>
        <Champ libelle="Prix de la voiture neuve" aide="Ce qu'elle coûtait achetée neuve." erreur={erreurs.valeurNeuve}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="valeur-neuve" accessibilityLabel="Prix de la voiture neuve, en francs CFA" inputMode="numeric" keyboardType="number-pad"
            placeholder="8 000 000" placeholderTextColor="#9A9DA6" value={r.valeurNeuve} onChangeText={(t) => changer({ valeurNeuve: formaterSaisie(t) })} style={s.montant} maxLength={14} />
        </Champ>
        <Champ libelle="Ce qu'elle vaut aujourd'hui" aide="Le prix auquel vous pourriez la vendre." erreur={erreurs.valeurDeclaree}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="valeur-declaree" accessibilityLabel="Valeur de la voiture aujourd'hui, en francs CFA" inputMode="numeric" keyboardType="number-pad"
            placeholder="5 000 000" placeholderTextColor="#9A9DA6" value={r.valeurDeclaree} onChangeText={(t) => changer({ valeurDeclaree: formaterSaisie(t) })} style={s.montant} maxLength={14} />
        </Champ>
        {r.formule !== 'PERSO' && r.formule !== 'ESSENTIEL' && (
          <Pressable testID="choisir-essentiel" accessibilityRole="button" onPress={essentiel} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline', textAlign: 'center' }}>Pas de vol ni d'incendie ? Choisir Essentiel</Texte>
          </Pressable>
        )}
      </ScrollView>
      <Pied><BoutonPrincipal testID="voir-offres" libelle="Voir les offres" icone="fleche" surAppui={voirLesOffres} /></Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 18 },
  grandPicto: { width: 60, height: 60, borderRadius: 18, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  montant: { flex: 1, minWidth: 0, fontSize: 22, fontFamily: F.tresGras, color: C.encre, paddingVertical: 12 },
});
