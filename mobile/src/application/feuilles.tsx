import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pastille } from '../compte/composants';
import { Texte } from '../ui/composants';
import { C, F, LARGEUR_MAX } from '../ui/theme';
import { BoutonPilule, V3 } from '../ui/v3';
import type { Nouveaute } from './nouveautes';

/** Feuille posée sur l'écran courant (même allure que la confirmation de déconnexion, maquette V4). */
function Feuille({ children, surFermer }: { children: React.ReactNode; surFermer?: () => void }) {
  const marges = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" visible statusBarTranslucent onRequestClose={() => surFermer?.()}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole={surFermer ? 'button' : undefined} accessibilityLabel={surFermer ? 'Fermer' : undefined}
          disabled={!surFermer} onPress={surFermer} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,15,58,0.55)' }]} />
        <View accessibilityViewIsModal style={[s.feuille, { paddingBottom: Math.max(marges.bottom, 16) + 12 }]}>
          <View style={s.poignee} />
          {children}
        </View>
      </View>
    </Modal>
  );
}

/** Nouvel APK / nouvelle version iOS à installer : conseillée (fermable) ou obligatoire (bloquante). */
export function FeuilleMiseAJour({ obligatoire, surMettreAJour, surPlusTard }: { obligatoire?: boolean; surMettreAJour: () => void; surPlusTard?: () => void }) {
  return (
    <Feuille surFermer={obligatoire ? undefined : surPlusTard}>
      <Pastille icone="telecharger" teinte={obligatoire ? 'orange' : 'bleu'} taille={68} rond />
      <Texte accessibilityRole="header" style={s.titre}>{obligatoire ? 'Mise à jour nécessaire' : 'Nouvelle version disponible'}</Texte>
      <Texte style={s.texte}>
        {obligatoire
          ? 'Cette version de Walloo24 n’est plus prise en charge. Installez la nouvelle version pour continuer : vos contrats et votre compte sont conservés.'
          : 'Une nouvelle version de Walloo24 est prête à installer. Vos contrats et votre compte sont conservés.'}
      </Texte>
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="mettre-a-jour" libelle="METTRE À JOUR" icone="telecharger" surAppui={surMettreAJour} /></View>
        {!obligatoire && <View style={{ flexDirection: 'row' }}><BoutonPilule testID="plus-tard" libelle="Plus tard" ton="gris" surAppui={() => surPlusTard?.()} /></View>}
      </View>
    </Feuille>
  );
}

/** « Quoi de neuf » : une fois, au premier lancement d'une nouvelle version. */
export function FeuilleNouveautes({ nouveautes, surFermer }: { nouveautes: Nouveaute[]; surFermer: () => void }) {
  return (
    <Feuille surFermer={surFermer}>
      <Pastille icone="cadeau" teinte="turquoise" taille={68} rond />
      <Texte accessibilityRole="header" style={s.titre}>Quoi de neuf ?</Texte>
      <Texte style={[s.texte, { marginTop: -8 }]}>Walloo24 vient de se mettre à jour (version {nouveautes[0].version}).</Texte>
      <ScrollView style={{ alignSelf: 'stretch', maxHeight: 280 }} contentContainerStyle={{ gap: 10 }}>
        {nouveautes.flatMap((n) => n.points).map((p, i) => (
          <View key={i} style={s.point}>
            <View style={s.puce} />
            <Texte style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: C.encre }}>{p}</Texte>
          </View>
        ))}
      </ScrollView>
      <View style={{ alignSelf: 'stretch', flexDirection: 'row' }}><BoutonPilule testID="compris" libelle="COMPRIS" surAppui={surFermer} /></View>
    </Feuille>
  );
}

const s = StyleSheet.create({
  feuille: {
    backgroundColor: C.blanc, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12,
    alignItems: 'center', gap: 14, width: '100%', maxWidth: LARGEUR_MAX, alignSelf: 'center',
  },
  poignee: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#D5D8E3' },
  titre: { fontSize: 20, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' },
  texte: { fontSize: 14, lineHeight: 20, color: C.gris, textAlign: 'center' },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  puce: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.orange, marginTop: 6 },
});
