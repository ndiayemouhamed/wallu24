import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { C } from './theme';

/**
 * Illustrations en couleur, à la manière de Wave : formes pleines, vue de profil, reconnaissables
 * sans lire (clients peu lettrés). Grille 64 × 64. Décoratives : le libellé de la tuile les nomme.
 */
const NOIR = '#1A1E1D';
const GRIS = '#5B5F6E';
const JANTE = '#C9CCD8';
const PHARE = '#FFC531';
const ORANGE = '#F35A12';
const PEAU = '#8D5A3B';

function Roue({ x, y, r = 9 }: { x: number; y: number; r?: number }) {
  return (
    <>
      <Circle cx={x} cy={y} r={r} fill={NOIR} />
      <Circle cx={x} cy={y} r={r * 0.42} fill={JANTE} />
    </>
  );
}

/** Moto de profil (vers la droite) ; avec un coffre de livraison si `livraison`. */
function Moto({ livraison = false }: { livraison?: boolean }) {
  return (
    <>
      <Roue x={14} y={47} />
      <Roue x={50} y={47} />
      <Path d="M14 47 26 35" stroke={C.bleu} strokeWidth={4} strokeLinecap="round" />
      <Path d="M50 47 43 23" stroke={C.bleu} strokeWidth={4} strokeLinecap="round" />
      <Path d="M18 42h14" stroke="#9A9DA6" strokeWidth={3} strokeLinecap="round" />
      <Rect x={24} y={33} width={14} height={10} rx={3} fill={GRIS} />
      <Path d="M24 33c2-7 8-10 16-9l5 4-3 5H24Z" fill={livraison ? C.bleu : ORANGE} />
      <Rect x={9} y={27} width={18} height={6} rx={3} fill={NOIR} />
      <Path d="M39 21l8-2" stroke={NOIR} strokeWidth={4} strokeLinecap="round" />
      <Circle cx={47} cy={28} r={3} fill={PHARE} />
      {livraison && (
        <>
          <Rect x={4} y={8} width={22} height={18} rx={3} fill={ORANGE} />
          <Path d="M4 15h22M15 8v7" stroke={C.blanc} strokeWidth={2} />
        </>
      )}
    </>
  );
}

/** Triporteur (tricycle à benne) : deux roues arrière, benne orange, cabine à l'avant. */
function Triporteur() {
  return (
    <>
      <Rect x={3} y={22} width={30} height={20} rx={3} fill={ORANGE} />
      <Path d="M3 29h30M3 35h30" stroke={C.blanc} strokeWidth={2} opacity={0.7} />
      <Roue x={11} y={48} r={8} />
      <Roue x={26} y={48} r={8} />
      <Roue x={52} y={48} r={8} />
      <Path d="M30 44h15" stroke={C.bleu} strokeWidth={4} strokeLinecap="round" />
      <Path d="M52 48 45 24" stroke={C.bleu} strokeWidth={4} strokeLinecap="round" />
      <Rect x={33} y={31} width={12} height={6} rx={3} fill={NOIR} />
      <Path d="M41 22l8-2" stroke={NOIR} strokeWidth={4} strokeLinecap="round" />
      <Circle cx={50} cy={31} r={3} fill={PHARE} />
    </>
  );
}

/** Usage personnel : un adulte et un enfant (trajets, famille). */
function Famille() {
  return (
    <>
      <Circle cx={24} cy={16} r={8} fill={PEAU} />
      <Path d="M10 56V40c0-8 6-13 14-13s14 5 14 13v16Z" fill={C.bleu} />
      <Circle cx={45} cy={29} r={6} fill={PEAU} />
      <Path d="M35 56V46c0-6 4-9 10-9s10 3 10 9v10Z" fill={ORANGE} />
    </>
  );
}

const DESSINS = {
  moto: () => <Moto />,
  livraison: () => <Moto livraison />,
  triporteur: () => <Triporteur />,
  famille: () => <Famille />,
} as const;
export type NomIllustration = keyof typeof DESSINS;

export function Illustration({ nom, taille = 56 }: { nom: NomIllustration; taille?: number }) {
  const Dessin = DESSINS[nom];
  return (
    <Svg width={taille} height={taille} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Dessin />
    </Svg>
  );
}
