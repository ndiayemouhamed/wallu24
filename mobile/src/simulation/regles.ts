/** Règles de saisie de la simulation Auto (écran V3 « Votre voiture »). */

/** Carburants proposés. Une voiture hybride précise le carburant de son moteur thermique (P10). */
export const CARBURANTS = [
  { code: 'ESSENCE', libelle: 'Essence', goutte: '#2E9E44' },
  { code: 'DIESEL', libelle: 'Gazole', goutte: '#1A1E1D' },
  { code: 'ELECTRIQUE', libelle: 'Électrique', goutte: null },
  { code: 'HYBRIDE', libelle: 'Hybride', goutte: '#2E9E44' },
] as const;
export type Carburant = (typeof CARBURANTS)[number]['code'];
export type MoteurHybride = 'ESSENCE' | 'DIESEL';
/** Énergie au sens des barèmes RC (contrat de l'API). */
export type Energie = 'ESSENCE' | 'DIESEL' | 'ELECTRIQUE' | 'HYBRIDE_ESSENCE' | 'HYBRIDE_DIESEL';

/** Catégorie 5 : motos, scooters et triporteurs. La RC se tarife par cylindrée (décision du 05/12/2026). */
export const CATEGORIE_MOTO = 5;
export type Engin = 'MOTO' | 'TRIPORTEUR';
export type Usage = 'PERSONNEL' | 'PROFESSIONNEL';
export const ENGINS: { code: Engin; libelle: string; aide: string }[] = [
  { code: 'MOTO', libelle: 'Moto', aide: 'Moto, scooter' },
  { code: 'TRIPORTEUR', libelle: 'Triporteur', aide: 'Tricycle, 3 roues' },
];
/** Usage principal, demandé pour la voiture et la moto ; sans effet sur la prime (S6). */
export const USAGES: { code: Usage; libelle: string; aide: string; aideVoiture: string }[] = [
  { code: 'PERSONNEL', libelle: 'Personnel', aide: 'Trajets, famille', aideVoiture: 'Trajets, famille, loisirs' },
  { code: 'PROFESSIONNEL', libelle: 'Professionnel', aide: 'Livraison, taxi-moto', aideVoiture: 'Travail, clients' },
];
export const CYLINDREE_MAX = 5000;

export const CV_MIN = 1;
export const CV_MAX = 50; // au-delà, le tarif 50 CV s'applique (T4)
export const CV_DEFAUT = 8;
export const PLACES_MIN = 1;
export const PLACES_MAX = 100;
export const PLACES_DEFAUT = 5;
export const ANNEE_MIN = 1950;
/** Au-delà, la saisie est sans doute une erreur de frappe (un zéro de trop). */
export const VALEUR_MAX = 1_000_000_000;

export type Reponses = {
  brancheId: number | null;
  categorie: number | null;
  /** Étape 1 : la voiture. Immatriculation et année ne changent pas le prix : gardées pour la souscription (lot 2). */
  immatriculation: string;
  annee: string;
  /** Marque et modèle lus sur la carte grise (facultatif, sans effet sur le prix). */
  marque: string;
  places: number;
  carburant: Carburant | null;
  moteurHybride: MoteurHybride | null;
  cv: number;
  valeurNeuve: string;
  valeurDeclaree: string;
  remorque: boolean;
  /** Moto (catégorie 5) : engin, cylindrée en cm³ (saisie) et usage, sans effet sur le prix. */
  engin: Engin;
  cylindree: string;
  usage: Usage;
  /**
   * Étape 2 : durée en mois, date de début (AAAA-MM-JJ, null = demain), formule ou garanties choisies.
   * `dateFin` : fin au jour près, au-delà des mois entiers (prorata des jours) ; null = fin après `dureeMois` mois.
   */
  dureeMois: number;
  dateDebut: string | null;
  dateFin?: string | null;
  formule: 'ESSENTIEL' | 'CONFORT' | 'SERENITE' | 'PERSO';
  garantiesPerso: string[];
};
export const REPONSES_VIDES: Reponses = {
  brancheId: null, categorie: null,
  immatriculation: '', annee: '', marque: '', places: PLACES_DEFAUT, carburant: null, moteurHybride: null, cv: CV_DEFAUT,
  valeurNeuve: '', valeurDeclaree: '', remorque: false,
  engin: 'MOTO', cylindree: '', usage: 'PERSONNEL',
  dureeMois: 12, dateDebut: null, dateFin: null, formule: 'CONFORT', garantiesPerso: ['RC'],
};

/** Énergie envoyée à l'API : « Hybride » + moteur essence → HYBRIDE_ESSENCE. */
export function energie(r: Pick<Reponses, 'carburant' | 'moteurHybride'>): Energie | null {
  if (r.carburant === 'HYBRIDE') return r.moteurHybride ? `HYBRIDE_${r.moteurHybride}` : null;
  return r.carburant;
}

/** Libellé court : « Hybride essence », « Gazole »… */
export function libelleCarburant(r: Pick<Reponses, 'carburant' | 'moteurHybride'>): string {
  if (r.carburant === 'HYBRIDE') return r.moteurHybride === 'DIESEL' ? 'Hybride gazole' : 'Hybride essence';
  return CARBURANTS.find((c) => c.code === r.carburant)?.libelle ?? '';
}

/** Ce qui change le prix : sert de clé aux calculs mis en cache. */
export function signatureTarif(r: Reponses): string {
  if (estMoto(r)) return [r.categorie, r.engin, r.cylindree, r.valeurDeclaree].join('|');
  return [r.categorie, energie(r), r.cv, r.places, r.valeurNeuve, r.valeurDeclaree, r.remorque].join('|');
}

export function estMoto(r: Pick<Reponses, 'categorie'>): boolean {
  return r.categorie === CATEGORIE_MOTO;
}

/** « 125 » → 125 ; null si ce n'est pas une cylindrée. */
export function lireCylindree(saisie: string | undefined): number | null {
  const n = Number((saisie ?? '').replace(/\D/g, ''));
  return Number.isInteger(n) && n >= 1 && n <= CYLINDREE_MAX ? n : null;
}

/** « Moto · 125 cm³ » */
export function libelleMoto(r: Pick<Reponses, 'engin' | 'cylindree'>): string {
  const engin = ENGINS.find((e) => e.code === r.engin)?.libelle ?? 'Moto';
  const cc = lireCylindree(r.cylindree);
  return cc ? `${engin} · ${cc}\u00a0cm³` : engin;
}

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

export function borner(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}
export const bornerCv = (cv: number) => borner(cv, CV_MIN, CV_MAX);
export const bornerPlaces = (p: number) => borner(p, PLACES_MIN, PLACES_MAX);

export type ChampVehicule = 'annee' | 'carburant' | 'moteurHybride' | 'valeurNeuve' | 'valeurDeclaree' | 'cylindree';
export type ErreursVehicule = Partial<Record<ChampVehicule, string>>;

function verifierValeur(saisie: string, exemple: string): string | undefined {
  const v = lireMontant(saisie);
  if (v === null || v === 0) return `Écrivez la valeur, par exemple ${exemple}`;
  if (v > VALEUR_MAX) return 'Valeur trop grande : vérifiez le nombre de zéros';
  return undefined;
}

export function verifierVehicule(r: Reponses, maintenant = new Date()): ErreursVehicule {
  const e: ErreursVehicule = {};
  const anneeMax = maintenant.getUTCFullYear() + 1; // modèles de l'année suivante
  const annee = Number(r.annee);
  if (!/^\d{4}$/.test(r.annee)) e.annee = "Écrivez l'année, par exemple 2018";
  else if (annee < ANNEE_MIN || annee > anneeMax) e.annee = `Année entre ${ANNEE_MIN} et ${anneeMax}`;
  if (!r.carburant) e.carburant = 'Touchez le carburant de votre voiture';
  else if (r.carburant === 'HYBRIDE' && !r.moteurHybride) e.moteurHybride = 'Touchez le moteur : essence ou gazole';
  return e;
}

/**
 * Valeur de la voiture (décision du 06/12/2026) : plus demandée à l'étape 1, seulement quand la
 * formule ou les garanties choisies en dépendent (écran « Valeur de la voiture »).
 */
export function verifierValeurs(r: Pick<Reponses, 'valeurNeuve' | 'valeurDeclaree'>): ErreursVehicule {
  const e: ErreursVehicule = {};
  const neuve = verifierValeur(r.valeurNeuve, '8 000 000');
  if (neuve) e.valeurNeuve = neuve;
  const declaree = verifierValeur(r.valeurDeclaree, '5 000 000');
  if (declaree) e.valeurDeclaree = declaree;
  return e;
}

function verifierAnnee(saisie: string, maintenant: Date): string | undefined {
  const anneeMax = maintenant.getUTCFullYear() + 1;
  const annee = Number(saisie);
  if (!/^\d{4}$/.test(saisie)) return "Écrivez l'année, par exemple 2018";
  if (annee < ANNEE_MIN || annee > anneeMax) return `Année entre ${ANNEE_MIN} et ${anneeMax}`;
  return undefined;
}

/** Moto : année et cylindrée obligatoires ; valeur facultative (vol et incendie seulement). */
export function verifierMoto(r: Reponses, maintenant = new Date()): ErreursVehicule {
  const e: ErreursVehicule = {};
  const annee = verifierAnnee(r.annee, maintenant);
  if (annee) e.annee = annee;
  if (!r.cylindree) e.cylindree = 'Écrivez la cylindrée, par exemple 125';
  else if (lireCylindree(r.cylindree) === null) e.cylindree = `Cylindrée entre 1 et ${CYLINDREE_MAX} cm³`;
  if (r.valeurDeclaree) {
    const v = lireMontant(r.valeurDeclaree);
    if (v !== null && v > VALEUR_MAX) e.valeurDeclaree = 'Valeur trop grande : vérifiez le nombre de zéros';
  }
  return e;
}

export function nombreErreurs(e: ErreursVehicule): number {
  return Object.values(e).filter(Boolean).length;
}
