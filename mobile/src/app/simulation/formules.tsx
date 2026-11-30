import { router } from 'expo-router';
import { View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { ENERGIES } from '../../simulation/regles';
import { BarreEtapes, BoutonSecondaire, Pied, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

/** Étape 2 : formules et prix (T12b). Provisoire : rappel des réponses. */
export default function Formules() {
  const { reponses: r } = useSimulation();
  const energie = ENERGIES.find((e) => e.code === r.energie)?.libelle ?? '';
  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={2} libelle="Étape 2 sur 3 : votre formule" surRetour={() => router.back()} />
      <View style={{ flex: 1, padding: 20, gap: 12 }}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Choisissez votre protection</Texte>
        <Texte testID="resume" style={{ fontFamily: F.gras }}>{`${energie} · ${r.cv} CV · ${r.valeur} F${r.remorque ? ' · avec remorque' : ''}`}</Texte>
        <Texte style={{ color: C.gris }}>Les prix des assureurs arrivent dans la prochaine version.</Texte>
      </View>
      <Pied><BoutonSecondaire libelle="Revenir à mes réponses" icone="retour" surAppui={() => router.back()} /></Pied>
    </View>
  );
}
