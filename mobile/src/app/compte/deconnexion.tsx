import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pastille } from '../../compte/composants';
import { useSession } from '../../session/ContexteSession';
import { numeroLisible } from '../../session/telephone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

/** Confirmation de déconnexion : feuille posée sur les paramètres, qu'on voit derrière le voile. */
export default function Deconnexion() {
  const { etat, deconnecter } = useSession();
  const marges = useSafeAreaInsets();
  const [envoi, setEnvoi] = useState(false);
  const numero = numeroLisible(etat.statut === 'connecte' ? etat.moi.telephone : null);
  const confirmer = async () => {
    setEnvoi(true);
    await deconnecter();
    router.dismissTo('/');
  };
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Annuler" onPress={() => router.back()} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,15,58,0.55)' }]} />
      <View accessibilityViewIsModal style={[s.feuille, { paddingBottom: Math.max(marges.bottom, 16) + 12 }]}>
        <View style={s.poignee} />
        <Pastille icone="sortie" teinte="rouge" taille={68} rond />
        <Texte accessibilityRole="header" style={{ fontSize: 20, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>Se déconnecter ?</Texte>
        <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris, textAlign: 'center' }}>
          {numero ? <>Pour revenir, il faudra votre numéro <Texte style={{ fontFamily: F.tresGras, color: C.encre, fontSize: 14 }}>{numero.replace(/ /g, '\u00A0')}</Texte> et votre code secret.</> : 'Pour revenir, il faudra votre numéro et votre code secret.'}
        </Texte>
        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          <Pressable testID="confirmer-deconnexion" accessibilityRole="button" disabled={envoi} onPress={confirmer}
            style={({ pressed }) => [s.rouge, (pressed || envoi) && { opacity: 0.85 }]}>
            <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 14, fontFamily: F.tresGras, color: C.blanc }}>SE DÉCONNECTER</Texte>
          </Pressable>
          <View style={{ flexDirection: 'row' }}><BoutonPilule testID="annuler" libelle="Annuler" ton="gris" surAppui={() => router.back()} /></View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  feuille: { backgroundColor: C.blanc, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, alignItems: 'center', gap: 14 },
  poignee: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#D5D8E3' },
  rouge: { height: 54, borderRadius: 999, backgroundColor: '#B02E2E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
