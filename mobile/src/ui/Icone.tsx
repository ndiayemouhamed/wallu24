import Svg, { Path } from 'react-native-svg';
import { C } from './theme';

/** Tracés 24 × 24 repris de la maquette V3. */
export const TRACES = {
  retour: 'M19 12H5M11 6l-6 6 6 6',
  fermer: 'M6 6l12 12M18 6 6 18',
  fleche: 'M5 12h14M13 6l6 6-6 6',
  chevron: 'M9 6l6 6-6 6',
  coche: 'M5 12.5 10 17l9-10',
  auto: 'M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2M5 11h14M8 13.5h.01M16 13.5h.01',
  pompe: 'M4 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14M3 20h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M6 8h6',
  eclair: 'M13 3 6 13h5l-1 8 7-10h-5l1-8Z',
  billet: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  remorque: 'M2 6h13v9H2zM6 18.5a1.8 1.8 0 1 0 0-.01M15 12h7',
  sansRemorque: 'M3 3l18 18M5 16V11l2-5h10l2 5v5H5zM8 13.5h.01M16 13.5h.01',
  alerte: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v6M12 16.5v.01',
  exclamation: 'M12 7v6M12 16.5v.01',
  simulations: 'M12 3l2.5 2.5L12 8 9.5 5.5zM5.5 9.5 8 12l-2.5 2.5L3 12zM18.5 9.5 21 12l-2.5 2.5L16 12zM12 16l2.5 2.5L12 21l-2.5-2.5z',
  sinistres: 'M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2M5 11h14M12 1.5v2.5M4 4l1.8 1.8M20 4l-1.8 1.8',
  contrats: 'M7 4l-3 3 3 3M4 7h10a3 3 0 0 1 3 3M17 20l3-3-3-3M20 17H10a3 3 0 0 1-3-3',
  objets: 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4',
  personne: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20.5c1.2-3.5 4-5 7.5-5s6.3 1.5 7.5 5',
  bouclier: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM9 12l2 2 4-4',
  pouce: 'M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2.5 2.5V9h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7',
  attention: 'M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17.2v.01',
  calendrier: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  horloge: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',
  maison: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5',
} as const;
export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, taille = 22, couleur = C.encre, epaisseur = 1.9 }: { nom: NomIcone; taille?: number; couleur?: string; epaisseur?: number }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={TRACES[nom]} stroke={couleur} strokeWidth={epaisseur} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Pictogrammes des branches et catégories : trait blanc, détail orange, sur carré bleu. */
const PICTOS = {
  auto: ['M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2M20 16v2M4 12h16', 'M8 14h.5M15.5 14h.5'],
  sante: ['M3 18h18M4 18v-6h16v6M8 12V9h4v3', 'M16 4v6M13 7h6'],
  maison: ['M4 20V10l6-4 6 4v10M8 20v-5h4v5', 'M16 8h4v12h-4'],
  voyage: ['M6 20V9h10v11M9 9V6h4v3M4 20h14', 'M15 5l4-2 1 2-3 2'],
  camion: ['M2 7h11v9H2zM13 10h4l3 3v3h-7', 'M6 18.5a1.5 1.5 0 1 0 0-.01M17 18.5a1.5 1.5 0 1 0 0-.01'],
  camion2: ['M2 6h12v10H2zM14 9h4l3 4v3h-7', 'M5 9h6M5 12h6'],
  bus: ['M4 4h16v12H4zM4 10h16M7 19v-3M17 19v-3', 'M7 13h.5M16.5 13h.5'],
  moto: ['M5 17a3 3 0 1 0 0-.01M19 17a3 3 0 1 0 0-.01M8 17h5l3-6h-4', 'M12 7h3l1 4'],
} as const;
export type NomPicto = keyof typeof PICTOS;

export function Picto({ nom, taille = 30 }: { nom: NomPicto; taille?: number }) {
  const [trait, detail] = PICTOS[nom];
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={trait} stroke={C.blanc} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={detail} stroke={C.orange} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
