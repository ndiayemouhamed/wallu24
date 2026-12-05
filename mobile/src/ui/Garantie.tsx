import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from './theme';

/** Pictogramme et couleur de chaque garantie (maquette V3). */
export const GARANTIES: Record<string, { trace: string; couleur: string }> = {
  RC: { trace: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM9 12l2 2 4-4', couleur: '#162166' },
  VOL: { trace: 'M5 10.5h14V20H5zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5', couleur: '#7A3DB8' },
  BDG: { trace: 'M3 9c3-3 15-3 18 0l-2 8H5zM12 7.5l-2 3.5 3 2-1.5 3.5', couleur: '#0B7A9B' },
  INC: { trace: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 3 0-2 0-4 0-6Z', couleur: '#C2410C' },
  PJ: { trace: 'M12 4v16M6 20h12M5 8h14M7 8l-3 6h6zM17 8l-3 6h6z', couleur: '#4D504F' },
  ASR: { trace: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 12h.01M18 12h.01', couleur: '#1F6B00' },
  IA: { trace: 'M10 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM4 20v-2.5a6 6 0 0 1 9-5.2M18 13v6M15 16h6', couleur: '#B42318' },
};
export const LIBELLES: Record<string, string> = { RC: 'Responsabilité civile', VOL: 'Vol', BDG: 'Bris de glace', INC: 'Incendie', PJ: 'Défense et recours', ASR: 'Avance sur recours', IA: 'Individuelle accident' };
const AUTRE = { trace: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5Z', couleur: '#5B5E66' };

/** Pastille de garantie ; barrée quand la compagnie ne la couvre pas. */
export function Pastille({ code, taille = 30, barree = false }: { code: string; taille?: number; barree?: boolean }) {
  const g = GARANTIES[code] ?? AUTRE;
  const icone = Math.round(taille * 0.57);
  return (
    <View style={{ width: taille, height: taille, borderRadius: taille * 0.3, backgroundColor: barree ? '#C9CCD8' : g.couleur, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={icone} height={icone} viewBox="0 0 24 24" fill="none">
        <Path d={g.trace} stroke={C.blanc} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      {barree && (
        <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" style={{ position: 'absolute' }}>
          <Path d="M4 4l16 16" stroke={C.rouge} strokeWidth={3} strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
}
