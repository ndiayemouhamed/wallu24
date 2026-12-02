import { View } from 'react-native';
import { Texte } from '../ui/composants';
import { C, F } from '../ui/theme';
import { V3 } from '../ui/v3';
import { AvisBientot, EcranCompte } from './composants';
import type { TexteLegal } from './textesLegaux';

/** Conditions générales ou politique de confidentialité, en sections. */
export function PageLegale({ texte }: { texte: TexteLegal }) {
  return (
    <EcranCompte titre={texte.titre}>
      <AvisBientot testID="version-provisoire">Version provisoire, en cours de relecture.</AvisBientot>
      <Texte style={{ fontSize: 12, color: C.gris }}>{`Mise à jour le ${texte.miseAJour}`}</Texte>
      {texte.sections.map((s) => (
        <View key={s.titre} style={{ gap: 6 }}>
          <Texte accessibilityRole="header" style={{ fontSize: 15, fontFamily: F.tresGras, color: V3.bleu }}>{s.titre}</Texte>
          {s.paragraphes.map((p) => <Texte key={p} style={{ fontSize: 14, lineHeight: 21, color: C.encre }}>{p}</Texte>)}
        </View>
      ))}
    </EcranCompte>
  );
}
