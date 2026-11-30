import type { components } from '../api/schema';
import { lireMontant, type Reponses } from './regles';

export type Requete = components['schemas']['SimulationAutoRequete'];
export type Resultat = components['schemas']['SimulationAutoResultat'];
export type Offre = components['schemas']['Offre'];

/** Formules définies par la plateforme, identiques pour toutes les compagnies (P11). */
export const FORMULES = [
  { code: 'ESSENTIEL', nom: 'Essentiel', niveau: 1, garanties: ['RC'] },
  { code: 'CONFORT', nom: 'Confort', niveau: 2, garanties: ['RC', 'VOL', 'BDG'] },
  { code: 'SERENITE', nom: 'Sérénité', niveau: 3, garanties: ['RC', 'VOL', 'BDG', 'INC', 'PJ'] },
] as const;
export type CodeFormule = (typeof FORMULES)[number]['code'] | 'PERSO';

export const DUREES = [1, 3, 6, 12] as const;

/**
 * Le formulaire ne demande qu'une valeur : elle sert de valeur à neuf et de valeur déclarée
 * (questions-ouvertes M1). Le nombre de places est sans effet sur la prime (S6) : 5 par défaut.
 */
export const PLACES_PAR_DEFAUT = 5;

export function construireRequete(r: Reponses, garanties: readonly string[], dureeMois: number, dateDebut: string): Requete {
  const valeur = lireMontant(r.valeur) ?? 0;
  return {
    vehicule: {
      categorie: r.categorie ?? 1,
      energie: r.energie ?? 'ESSENCE',
      puissanceFiscaleCv: r.cv,
      remorque: r.remorque,
      nombrePlaces: PLACES_PAR_DEFAUT,
      valeurNeuve: valeur,
      valeurDeclaree: valeur,
    },
    garanties: [...garanties],
    dureeMois,
    dateDebut,
  };
}

/** Prix le plus bas parmi les offres complètes (sinon parmi toutes) : « dès … F ». */
export function prixDepart(res: Resultat | undefined): number | null {
  if (!res || res.offres.length === 0) return null;
  const completes = res.offres.filter((o) => o.complete);
  return Math.min(...(completes.length ? completes : res.offres).map((o) => o.totalPrime));
}

export type OffreClassee = { offre: Offre; moinsChere: boolean; manquantes: { code: string; libelle: string }[] };

/**
 * Offres complètes d'abord, par prix croissant ; la moins chère des complètes est marquée.
 * Une offre incomplète (S7) garde ses garanties manquantes pour l'expliquer au client.
 */
export function classerOffres(res: Resultat): OffreClassee[] {
  const manquantes = (o: Offre) => o.lignes.filter((l) => l.statut !== 'ACCORDEE').map((l) => l.garantie);
  const tri = [...res.offres].sort((a, b) => Number(b.complete) - Number(a.complete) || a.totalPrime - b.totalPrime);
  return tri.map((offre, i) => ({ offre, moinsChere: i === 0 && offre.complete, manquantes: manquantes(offre) }));
}

/** Date du jour à Dakar (UTC+0, sans heure d'été), au format AAAA-MM-JJ. */
export function aujourdhui(maintenant = new Date()): string {
  return maintenant.toISOString().slice(0, 10);
}
export function ajouterJours(date: string, jours: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}
/** 2026-12-01 → 01/12/2026 */
export function dateCourte(date: string): string {
  const [a, m, j] = date.split('-');
  return `${j}/${m}/${a}`;
}
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** 2026-12-01 → « mardi 1 décembre » */
export function dateLongue(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}
