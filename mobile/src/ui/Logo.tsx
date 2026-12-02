import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Texte } from './composants';
import { F } from './theme';

/** Couleurs de la marque (canevas « Walloo24 — Logo »). */
const MARQUE = { bleu: '#141C6B', orange: '#F35A12', orangeSombre: '#FF7A3D', blanc: '#FFFFFF' };

const BOUCLIER = 'M60 18 L92 29 V56 C92 78 78 93 60 101 C42 93 28 78 28 56 V29 Z';
const MOITIE_DROITE = 'M60 18 L92 29 V56 C92 78 78 93 60 101 Z';

/** Le symbole Walloo24 : un bouclier coupé en deux, la moitié droite en orange. */
export function Bouclier({ hauteur, sombre = false }: { hauteur: number; sombre?: boolean }) {
  return (
    <Svg width={(hauteur * 68) / 87} height={hauteur} viewBox="26 16 68 87" accessible={false}>
      <Path d={BOUCLIER} fill={sombre ? MARQUE.blanc : MARQUE.bleu} />
      <Path d={MOITIE_DROITE} fill={MARQUE.orange} />
    </Svg>
  );
}

/** Logo complet : symbole + « walloo24 ». `sombre` pour un fond bleu. */
export function Logo({ taille = 20, sombre = false }: { taille?: number; sombre?: boolean }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Walloo24" style={{ flexDirection: 'row', alignItems: 'center', gap: taille * 0.4 }}>
      <Bouclier hauteur={taille * 1.35} sombre={sombre} />
      <Texte style={{ color: sombre ? MARQUE.blanc : MARQUE.bleu, fontFamily: F.tresGras, fontSize: taille, letterSpacing: -0.5 }}>
        walloo<Texte style={{ color: sombre ? MARQUE.orangeSombre : MARQUE.orange, fontFamily: F.tresGras, fontSize: taille }}>24</Texte>
      </Texte>
    </View>
  );
}
