import type { components } from '../api/schema';

export type PlageRc = components['schemas']['PlageRc'];
type Energie = PlageRc['energie'];

/** Modèle Walloo24 du barème RC (BO-D1) : une ligne par plage de puissance. */
export const COLONNES_MODELE = ['Catégorie', 'Énergie', 'Remorque', 'Puissance de (CV)', 'Puissance à (CV)', 'Prime annuelle (FCFA)'] as const;

export const ENERGIES: [Energie, string][] = [
  ['ESSENCE', 'Essence'], ['DIESEL', 'Diesel'], ['HYBRIDE_ESSENCE', 'Hybride essence'], ['HYBRIDE_DIESEL', 'Hybride diesel'], ['ELECTRIQUE', 'Électrique'],
];

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().trim();

function energie(v: unknown): Energie | null {
  const t = sansAccents(String(v ?? '')).replace(/[\s/-]+/g, '_');
  const alias: Record<string, Energie> = {
    ESSENCE: 'ESSENCE', DIESEL: 'DIESEL', HYBRIDE_ESSENCE: 'HYBRIDE_ESSENCE', HYBRIDE_DIESEL: 'HYBRIDE_DIESEL', ELECTRIQUE: 'ELECTRIQUE',
    ESSENCE_ELECT: 'HYBRIDE_ESSENCE', DIESEL_ELECT: 'HYBRIDE_DIESEL', '100%_ELECT': 'ELECTRIQUE',
  };
  return alias[t] ?? null;
}

function entier(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null;
  const t = String(v ?? '').replace(/[\s\u00a0\u202f]/g, '');
  return /^\d+$/.test(t) ? Number(t) : null;
}

export type Refus = { ligne: number; message: string };

/**
 * Lit les lignes d'une feuille au modèle Walloo24. La première ligne porte les titres ; chaque
 * ligne refusée est rapportée avec son numéro dans le fichier. Les contrôles de continuité des
 * plages restent ceux du serveur (simulation de contrôle).
 */
export function lireModeleRc(lignes: unknown[][]): { plages: PlageRc[]; refus: Refus[] } {
  const refus: Refus[] = [];
  const plages: PlageRc[] = [];
  const titres = (lignes[0] ?? []).map((t) => sansAccents(String(t ?? '')));
  const attendus = COLONNES_MODELE.map(sansAccents);
  if (attendus.some((t, i) => titres[i] !== t)) {
    return { plages, refus: [{ ligne: 1, message: `Titres attendus : ${COLONNES_MODELE.join(', ')}. Téléchargez le modèle.` }] };
  }
  lignes.slice(1).forEach((l, i) => {
    const numero = i + 2;
    if (l.every((c) => c === null || c === undefined || String(c).trim() === '')) return;
    const categorie = sansAccents(String(l[0] ?? ''));
    const e = energie(l[1]);
    const remorque = sansAccents(String(l[2] ?? ''));
    const de = entier(l[3]);
    const a = entier(l[4]);
    const montant = entier(l[5]);
    const erreurs: string[] = [];
    if (!/^CAT[1-5]$/.test(categorie)) erreurs.push('catégorie de CAT1 à CAT5');
    if (!e) erreurs.push('énergie inconnue');
    if (!['OUI', 'NON'].includes(remorque)) erreurs.push('remorque OUI ou NON');
    if (de === null || a === null || de < 1 || a > 50 || a < de) erreurs.push('puissances de 1 à 50 CV, « de » ≤ « à »');
    if (montant === null || montant <= 0) erreurs.push('prime entière positive');
    if (erreurs.length) { refus.push({ ligne: numero, message: erreurs.join(' ; ') }); return; }
    plages.push({ categorie, energie: e!, remorque: remorque === 'OUI', de: de!, a: a!, montant: montant! });
  });
  return { plages, refus };
}

/** Lignes du modèle, préremplies avec les plages données. */
export function lignesModele(plages: PlageRc[]): (string | number)[][] {
  const libelle = (e: Energie) => e;
  return [
    [...COLONNES_MODELE],
    ...trier(plages).map((p) => [p.categorie, libelle(p.energie), p.remorque ? 'OUI' : 'NON', p.de, p.a, p.montant]),
  ];
}

export function trier(plages: PlageRc[]): PlageRc[] {
  const ordre = ENERGIES.map(([e]) => e);
  return [...plages].sort((x, y) => x.categorie.localeCompare(y.categorie) || ordre.indexOf(x.energie) - ordre.indexOf(y.energie)
    || Number(x.remorque) - Number(y.remorque) || x.de - y.de);
}

/** Fraction en texte (« 0.0021 ») ↔ pourcentage lisible (« 0,21 »). */
export function fractionVersPourcent(fraction: string | undefined): string {
  if (!fraction) return '';
  const n = Number(fraction) * 100;
  return Number.isFinite(n) ? String(Number(n.toFixed(6))).replace('.', ',') : '';
}

export function pourcentVersFraction(pourcent: string): string | null {
  const t = pourcent.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (n > 100) return null;
  return String(Number((n / 100).toFixed(8)));
}

export const montantFcfa = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toLocaleString('fr-FR')} FCFA`);
