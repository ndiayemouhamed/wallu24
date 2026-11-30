import { accueil } from '../../session/navigation';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { BoutonPrincipal, BoutonSecondaire, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

/** Aucune compagnie ne propose encore ce produit (catégorie sans barème ou aucune offre). */
export default function AucuneOffre() {
  const marges = useSafeAreaInsets();
  return (
    <View style={[s.ecran, { paddingTop: marges.top + 24, paddingBottom: Math.max(marges.bottom, 16) + 12 }]}>
      <View style={s.illu}>
        <Svg width={72} height={72} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2M5 11h14M3 3l18 18" stroke={C.gris} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <Texte accessibilityRole="header" style={s.titre}>Pas encore d'offre pour ce véhicule</Texte>
      <Texte style={s.texte}>Aucun assureur ne propose encore cette assurance sur Walloo24.</Texte>
      <View style={s.boutons}>
        <BoutonPrincipal libelle="Assurer une autre voiture" icone="auto" surAppui={() => router.dismissTo('/simulation/categorie')} />
        <BoutonSecondaire libelle="Retour à l'accueil" icone="retour" surAppui={() => accueil()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: C.blanc, alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  illu: { marginTop: 40, width: 140, height: 140, borderRadius: 70, backgroundColor: '#EEEEF0', alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 24, lineHeight: 30, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  texte: { fontSize: 16, lineHeight: 24, color: C.gris, textAlign: 'center', maxWidth: 300 },
  boutons: { marginTop: 'auto', alignSelf: 'stretch', gap: 10 },
});
