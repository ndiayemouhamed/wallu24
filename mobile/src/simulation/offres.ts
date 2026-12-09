import type { components } from '../api/schema';
import { energie, estMoto, lireCylindree, lireMontant, type Reponses } from './regles';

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

/**
 * Formules moto (catégorie 5), sur le modèle de Wave : responsabilité civile seule, plus défense et
 * recours, plus individuelle accident. Mêmes codes que l'Auto, garanties propres aux motos.
 */
export const FORMULES_MOTO = [
  { code: 'ESSENTIEL', nom: 'Essentiel', niveau: 1, garanties: ['RC'] },
  { code: 'CONFORT', nom: 'Étendu', niveau: 2, garanties: ['RC', 'PJ'] },
  { code: 'SERENITE', nom: 'Confort', niveau: 3, garanties: ['RC', 'PJ', 'IA'] },
] as const;

type Formule = { code: 'ESSENTIEL' | 'CONFORT' | 'SERENITE'; nom: string; niveau: number; garanties: readonly string[] };

export function formulesPour(r: Pick<Reponses, 'categorie'>): readonly Formule[] {
  return estMoto(r) ? FORMULES_MOTO : FORMULES;
}

/** Garanties qu'on peut choisir une à une : celles des motos ne sont pas celles des voitures. */
export const GARANTIES_MOTO = ['RC', 'PJ', 'IA', 'VOL', 'INC'] as const;
/** Moto : vol et incendie se calculent sur la valeur de la moto. */
export const GARANTIES_SUR_VALEUR = ['VOL', 'INC'] as const;

/**
 * Voiture : garanties calculées sur la valeur (vol, incendie, avance sur recours). Sans valeur,
 * leur prix n'est qu'un minimum : l'écran « Valeur de la voiture » la demande avant les offres.
 */
export const GARANTIES_SUR_VALEUR_VOITURE = ['VOL', 'INC', 'ASR'] as const;

/** Garanties de la formule choisie, ou celles choisies une à une. */
export function garantiesChoisies(r: Pick<Reponses, 'categorie' | 'formule' | 'garantiesPerso'>): readonly string[] {
  const f = formulesPour(r).find((x) => x.code === r.formule);
  return f ? f.garanties : r.garantiesPerso;
}

/** Voiture : la valeur manque alors que ces garanties en dépendent. Moto : jamais (valeur à l'étape 1). */
export function valeurRequise(r: Pick<Reponses, 'categorie' | 'valeurNeuve' | 'valeurDeclaree'>, garanties: readonly string[]): boolean {
  if (estMoto(r)) return false;
  if (!garanties.some((g) => (GARANTIES_SUR_VALEUR_VOITURE as readonly string[]).includes(g))) return false;
  return !lireMontant(r.valeurNeuve) || !lireMontant(r.valeurDeclaree);
}

export function garantieProposee(r: Pick<Reponses, 'categorie'>, code: string): boolean {
  return estMoto(r) ? (GARANTIES_MOTO as readonly string[]).includes(code) : code !== 'IA';
}

/** Véhicule au sens de l'API (simulation et devis). */
export function vehiculeApi(r: Reponses): Requete['vehicule'] {
  if (estMoto(r)) {
    const valeur = lireMontant(r.valeurDeclaree) ?? 0;
    return {
      categorie: r.categorie ?? 5,
      energie: 'ESSENCE',               // sans effet sur la RC moto
      puissanceFiscaleCv: 1,            // idem
      remorque: false,
      nombrePlaces: r.engin === 'TRIPORTEUR' ? 3 : 2,
      valeurNeuve: valeur,
      valeurDeclaree: valeur,
      cylindreeCm3: lireCylindree(r.cylindree),
      engin: r.engin,
      usage: r.usage,
      ...(r.marque ? { marque: r.marque } : {}),
    };
  }
  return {
    categorie: r.categorie ?? 1,
    energie: energie(r) ?? 'ESSENCE',
    puissanceFiscaleCv: r.cv,
    remorque: r.remorque,
    nombrePlaces: r.places,
    valeurNeuve: lireMontant(r.valeurNeuve) ?? 0,
    valeurDeclaree: lireMontant(r.valeurDeclaree) ?? 0,
    usage: r.usage,
    ...(r.marque ? { marque: r.marque } : {}),
  };
}

export const DUREES = [1, 3, 6, 12] as const;

/**
 * Requête de simulation. Avec `dateFin` (fin au jour près), le serveur calcule au prorata des jours
 * et ignore `dureeMois` ; sans, la durée est en mois entiers.
 */
export function construireRequete(r: Reponses, garanties: readonly string[], dureeMois: number, dateDebut: string, dateFin: string | null = null): Requete {
  return {
    vehicule: vehiculeApi(r),
    garanties: [...garanties],
    dureeMois,
    dateDebut,
    ...(dateFin ? { dateFin } : {}),
  };
}

/** Période de la simulation : début (demain par défaut), durée en mois et jours, dernier jour couvert. */
export type Periode = { dateDebut: string; dureeMois: number; jours: number; fin: string; dateFin: string | null };
export function periode(r: Pick<Reponses, 'dateDebut' | 'dureeMois' | 'dateFin'>, jour = aujourdhui()): Periode {
  const dateDebut = r.dateDebut ?? ajouterJours(jour, 1);
  const choisie = r.dateFin ?? null;
  if (choisie && choisie >= dateFin(dateDebut, 1) && choisie <= dateFin(dateDebut, 12)) {
    const { mois, jours } = decouperDuree(dateDebut, choisie);
    return { dateDebut, dureeMois: mois, jours, fin: choisie, dateFin: jours > 0 ? choisie : null };
  }
  return { dateDebut, dureeMois: r.dureeMois, jours: 0, fin: dateFin(dateDebut, r.dureeMois), dateFin: null };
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
/**
 * Dernier jour couvert : veille du même jour, `mois` mois plus tard (comme le serveur :
 * `plusMonths(mois).minusDays(1)`, le jour étant ramené au dernier du mois s'il n'existe pas).
 */
export function dateFin(debut: string, mois: number): string {
  const [a, m, j] = debut.split('-').map(Number);
  const cible = new Date(Date.UTC(a, m - 1 + mois, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(j, dernier));
  return ajouterJours(cible.toISOString().slice(0, 10), -1);
}
/** Dernier jour couvert pour `mois` mois entiers puis `jours` jours. */
export function finDuree(debut: string, mois: number, jours: number): string {
  return ajouterJours(dateFin(debut, mois), jours);
}
/** Période du `debut` au `fin` inclus en mois entiers puis jours restants (comme le serveur). */
export function decouperDuree(debut: string, fin: string): { mois: number; jours: number } {
  let mois = 0;
  while (mois < 12 && dateFin(debut, mois + 1) <= fin) mois++;
  const ecart = (Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${dateFin(debut, mois)}T00:00:00Z`)) / 86_400_000;
  return { mois, jours: Math.round(ecart) };
}
/** « 12 mois », « 3 mois et 12 jours », « 1 mois et 1 jour ». */
export function libelleDuree(mois: number, jours = 0): string {
  const j = jours === 1 ? '1 jour' : `${jours} jours`;
  if (!jours) return `${mois} mois`;
  return mois ? `${mois} mois et ${j}` : j;
}
/** 2026-12-01 → 01/12/2026 */
export function dateCourte(date: string): string {
  const [a, m, j] = date.split('-');
  return `${j}/${m}/${a}`;
}
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** 2026-12-01 → « mardi 1 décembre » */
export function dateLongue(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}
/** 2027-12-08 → « 8 déc. 2027 » */
export function dateAbregee(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCDate()} ${MOIS_COURTS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
