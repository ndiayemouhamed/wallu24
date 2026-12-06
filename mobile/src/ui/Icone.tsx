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
  mallette: 'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16M11 13v2h2v-2',
  contrats: 'M7 4l-3 3 3 3M4 7h10a3 3 0 0 1 3 3M17 20l3-3-3-3M20 17H10a3 3 0 0 1-3-3',
  objets: 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4',
  personne: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20.5c1.2-3.5 4-5 7.5-5s6.3 1.5 7.5 5',
  bouclier: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM9 12l2 2 4-4',
  pouce: 'M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2.5 2.5V9h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7',
  attention: 'M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17.2v.01',
  calendrier: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  horloge: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',
  maison: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z',
  telecharger: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  partager: 'M4 12v7h16v-7M12 3v12M7.5 7.5 12 3l4.5 4.5',
  recharger: 'M4 4v6h6M20 20v-6h-6M5.5 15A7.5 7.5 0 0 0 19 16M18.5 9A7.5 7.5 0 0 0 5 8',
  poubelle: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
  mobile: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM11 18.5h2',
  document: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M9.5 12h6M9.5 15.5h6',
  papiers: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
  // Carte grise vue de face : où lire la cylindrée (ligne surlignée).
  carteGrise: 'M3 5.5h18v13H3zM6 9h5M6 12.5h12M6 15.5h7',
  appareil: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  groupe: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.5 20c.8-3.5 3-5 5.5-5s4.7 1.5 5.5 5M16 11a3 3 0 1 0 0-6M17.5 15c2 .4 3.5 2 4 5',
  message: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8v5M12 16h.01',
  combine: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  plus: 'M12 5v14M5 12h14',
  plaque: 'M3 9h18v6H3zM7 12h.01M17 12h.01',
  crayon: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  bouclierVide: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5Z',
  cadenas: 'M5 10.5h14V20H5zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5',
  vitre: 'M3 9c3-3 15-3 18 0l-2 8H5zM12 7.5l-2 3.5 3 2-1.5 3.5',
  feu: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5Z',
  rayure: 'M4 20 20 4M7 4h4M4 7v4M13 20h4M20 13v4',
  points: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12h.01M12 12h.01M16 12h.01',
  lieu: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21ZM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  police: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM12 8.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4Z',
  interdit: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM5.6 5.6l12.8 12.8',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01',
  envoi: 'M4 12 20 4l-6 16-3-7-7-1Z',
  soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  viser: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  // Accueil V4 (canevas, rangée « Proposition V4 ») : icônes au trait fin, arrondies.
  voiture: 'M5 17H3v-4l2-5.5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5L21 13v4h-2M3 13h18M9.5 17h5M7.5 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM16.5 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  // Moto de profil : roues, selle, réservoir, fourche et guidon (lisible sans texte).
  moto: 'M5 13.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19 13.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 16.5l3-4.5M19 16.5 15.8 7.5H13.5M8.5 16.5h6l2-5.5M3.5 10.5h5.5M9 12h7l.8-2.2c-2.5-1.2-5.5-.8-7.8 2.2Z',
  calculatrice: 'M7.5 3h9A2.5 2.5 0 0 1 19 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18.5v-13A2.5 2.5 0 0 1 7.5 3ZM8.5 7h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5v3M8.5 17.5h.01M12 17.5h.01',
  paiementMobile: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM11 18.5h2M9.5 10.5l2 2 3.5-3.5',
  attestation: 'M14 2.5H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5zM14 2.5v5h5M9 14.5l2 2 4-4',
  casque: 'M3 14v-2a9 9 0 0 1 18 0v2M21 16a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2zM3 16a2 2 0 0 0 2 2h1v-6H5a2 2 0 0 0-2 2z',
  accueil: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  // Paramètres du compte (canevas, rangée « Proposition V4 · paramètres du compte »).
  cadeau: 'M3 8h18v5H3zM5 13v7h14v-7M12 8v12M12 8c-2-4-6-4-6-1.5S10 8 12 8zM12 8c2-4 6-4 6-1.5S14 8 12 8z',
  etiquette: 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM7.5 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  copier: 'M9 9h12v12H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  question: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
  empreinte: 'M12 11v3a8 8 0 0 1-1.5 4.7M8.5 7.5A5 5 0 0 1 17 11v1.5a14 14 0 0 1-.8 4.5M6 10.5a6.5 6.5 0 0 1 .7-3M7.6 15c.3-1.2.4-2.6.4-4a4 4 0 0 1 4-4M14.8 20.3c.4-1 .7-2.1.9-3.3M20 15.5c.2-1.5.2-3 0-4.5a8 8 0 0 0-13.5-4.7',
  sortie: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10',
  rappel: 'M15 3h6v6M21 3l-7 7M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8',
  bas: 'M6 9l6 6 6-6',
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
  moto: ['M5 13.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19 13.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 16.5l3-4.5M19 16.5 15.8 7.5H13.5M8.5 16.5h6l2-5.5M3.5 10.5h5.5', 'M9 12h7l.8-2.2c-2.5-1.2-5.5-.8-7.8 2.2Z'],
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
