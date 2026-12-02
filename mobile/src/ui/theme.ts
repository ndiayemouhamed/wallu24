/** Couleurs et typographie de la maquette V3 (canevas « Walloo24 — Nouveau back office », rangée mobile). */
export const C = {
  bleu: '#162166',
  orange: '#F35A12',
  encre: '#1A1E1D',
  gris: '#4D504F',
  ligne: '#E6E8F0',
  doux: '#F5F6FA',
  lavande: '#EEF0FB',
  boutonGris: '#E3E4E8',
  inactif: '#9AA0C8',
  rouge: '#A30D00',
  rougeFond: '#FFE7E6',
  rougeChamp: '#FFF5F4',
  vert: '#1F6B00',
  blanc: '#FFFFFF',
} as const;

export const F = {
  normal: 'Montserrat_500Medium',
  demi: 'Montserrat_600SemiBold',
  gras: 'Montserrat_700Bold',
  tresGras: 'Montserrat_800ExtraBold',
} as const;

/**
 * Agrandissement maximal du texte réglé dans Android/iOS. Au-delà, les mots se coupent
 * au milieu sur les écrans étroits (écran externe du Galaxy Z Fold : environ 344 dp).
 */
export const ECHELLE_MAX = 1.2;

/** Largeur maximale (dp) de l'application : au-delà (Fold ouvert, tablette, web), elle reste centrée. */
export const LARGEUR_MAX = 520;

/** Largeur (dp) sous laquelle les écrans passent en version compacte. */
export const LARGEUR_ETROITE = 380;
