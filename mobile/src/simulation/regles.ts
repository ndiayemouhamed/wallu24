/** Règles de saisie de la simulation Auto (écran V3 « Votre voiture »). */

/** Énergies proposées : un véhicule hybride se déclare avec le carburant de son moteur (P10). */
export const ENERGIES = [
  { code: 'ESSENCE', libelle: 'Essence', goutte: '#2E9E44' },
  { code: 'DIESEL', libelle: 'Gazole', goutte: '#1A1E1D' },
  { code: 'ELECTRIQUE', libelle: 'Électrique', goutte: null },
] as const;
export type Energie = (typeof ENERGIES)[number]['code'];

export const CV_MIN = 1;
export const CV_MAX = 50; // au-delà, le tarif 50 CV s'applique (T4)
export const CV_DEFAUT = 8;
/** Au-delà, la saisie est sans doute une erreur de frappe (un zéro de trop). */
export const VALEUR_MAX = 1_000_000_000;

export type Reponses = {
  brancheId: number | null;
  categorie: number | null;
  energie: Energie | null;
  cv: number;
  valeur: string;
  remorque: boolean;
  /** Étape 2 : durée en mois, date de début (AAAA-MM-JJ, null = demain), formule ou garanties choisies. */
  dureeMois: number;
  dateDebut: string | null;
  formule: 'ESSENTIEL' | 'CONFORT' | 'SERENITE' | 'PERSO';
  garantiesPerso: string[];
};
export const REPONSES_VIDES: Reponses = {
  brancheId: null, categorie: null, energie: null, cv: CV_DEFAUT, valeur: '', remorque: false,
  dureeMois: 12, dateDebut: null, formule: 'CONFORT', garantiesPerso: ['RC'],
};

/** « 6 000 000 », « 6.000.000 F » → 6000000 ; null si ce n'est pas un montant. */
export function lireMontant(saisie: string): number | null {
  const chiffres = saisie.replace(/[\s  .,]|f(\s*cfa)?$/gi, '');
  if (!/^\d+$/.test(chiffres)) return null;
  return Number(chiffres);
}

/** 6000000 → « 6 000 000 » (espaces fines insécables, comme le Figma). */
export function formaterMontant(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Garde les chiffres d'une saisie en cours et les regroupe par milliers. */
export function formaterSaisie(saisie: string): string {
  const chiffres = saisie.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
  return chiffres ? formaterMontant(Number(chiffres)) : '';
}

export function bornerCv(cv: number): number {
  return Math.min(CV_MAX, Math.max(CV_MIN, Math.round(cv)));
}

export type ErreursVehicule = Partial<Record<'energie' | 'valeur', string>>;

export function verifierVehicule(r: Reponses): ErreursVehicule {
  const e: ErreursVehicule = {};
  if (!r.energie) e.energie = 'Touchez le carburant de votre voiture';
  const v = lireMontant(r.valeur);
  if (v === null || v === 0) e.valeur = 'Écrivez la valeur, par exemple 5 000 000';
  else if (v > VALEUR_MAX) e.valeur = 'Valeur trop grande : vérifiez le nombre de zéros';
  return e;
}

export function nombreErreurs(e: ErreursVehicule): number {
  return Object.values(e).filter(Boolean).length;
}
