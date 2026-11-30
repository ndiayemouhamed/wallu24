import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSimulation } from '../simulation/ContexteSimulation';
import { Icone } from '../ui/Icone';
import { BoutonPrincipal, BoutonSecondaire, Texte } from '../ui/composants';
import { C, F } from '../ui/theme';

/** Parties prévues au lot 2 (compte, simulations enregistrées, contrats, objets) ou au lot 3 (sinistres). */
export default function Bientot() {
  const { titre } = useLocalSearchParams<{ titre?: string }>();
  const { recommencer } = useSimulation();
  const marges = useSafeAreaInsets();
  return (
    <View style={[s.ecran, { paddingTop: marges.top + 24, paddingBottom: Math.max(marges.bottom, 16) + 12 }]}>
      <View style={s.illu}><Icone nom="horloge" taille={72} couleur={C.bleu} epaisseur={1.6} /></View>
      <Texte accessibilityRole="header" style={s.titre}>{titre ?? 'Bientôt disponible'}</Texte>
      <Texte style={s.texte}>Cette partie arrive dans une prochaine version. Vous pouvez déjà comparer les prix des assureurs.</Texte>
      <View style={s.boutons}>
        <BoutonPrincipal libelle="Faire une simulation" icone="auto" surAppui={() => { recommencer(); router.replace('/simulation/branche'); }} />
        <BoutonSecondaire libelle="Retour à l'accueil" icone="retour" surAppui={() => router.back()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: C.blanc, alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  illu: { marginTop: 40, width: 140, height: 140, borderRadius: 70, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  texte: { fontSize: 16, lineHeight: 24, color: C.gris, textAlign: 'center', maxWidth: 300 },
  boutons: { marginTop: 'auto', alignSelf: 'stretch', gap: 10 },
});
