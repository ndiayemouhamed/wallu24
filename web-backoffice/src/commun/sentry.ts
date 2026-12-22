import * as Sentry from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';

/**
 * Erreurs du back office vers Sentry (docs/deploiement.md, section « Sentry »).
 * Le DSN est lu au démarrage sur /sentry.json, servi par nginx avec les variables du conteneur
 * (la même image sert la recette et la production). DSN vide, serveur de développement ou tests :
 * Sentry n'est pas démarré.
 *
 * Aucune donnée personnelle : ni utilisateur, ni cookies, en-têtes, corps ou paramètres de requête ;
 * téléphones, plaques, châssis, pièces, e-mails et jetons masqués dans le texte envoyé.
 */
const REGLES: Array<{ motif: RegExp; par: string }> = [
  { motif: /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, par: '[jeton]' },
  { motif: /Bearer\s+[\w.~+/-]+=*/gi, par: 'Bearer [jeton]' },
  // Ancrée en début de mot et bornée : temps linéaire, même sur un long texte sans « @ ».
  { motif: /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}\.[\w.-]{1,190}/g, par: '[email]' },
  { motif: /\b(?=[A-HJ-NPR-Z0-9]{0,16}\d)(?=[A-HJ-NPR-Z0-9]{0,16}[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\b/gi, par: '[chassis]' },
  // Plaques : DK-1234-AB, AA 123 BC… ; en minuscules, sans espace (dk-1234-ab, dk1234ab).
  { motif: /\b[A-Z]{2}[ -]?\d{3,4}[ -]?[A-Z]{1,2}\b/g, par: '[plaque]' },
  { motif: /\b[a-z]{2}-?\d{3,4}-?[a-z]{1,2}\b/gi, par: '[plaque]' },
  { motif: /\b[A-Z]{1,2}\d{7,8}\b/g, par: '[piece]' },
];

/** Suite de chiffres et de séparateurs, entière : masquée si elle compte au moins 9 chiffres. */
const NUMERO = /(?<![\w+])\+?\d[\d .-]{7,62}\d(?!\w)/g;

/**
 * Paramètres d'adresse dans un texte libre (?q=…&demo=…) : retirés avec leur valeur (nom cherché,
 * téléphone, code de vérification). Nom de paramètre borné : temps linéaire.
 */
const PARAMETRE = /[?&][\w.%[\]-]{1,64}=[^\s&"'<>#]*/g;

/** Champs qui portent une adresse : requêtes (url) et changements de page (from, to). */
const ADRESSES = new Set(['url', 'from', 'to']);

/** UUID, dates et heures ISO : utiles au diagnostic, laissés intacts (aucune règle ne s'y applique). */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/.source;
const HEURE = /[0-2]\d:[0-5]\d(?::[0-5]\d(?:[.,]\d{1,9})?)?(?!\d)/.source;
const DATE = /[12]\d{3}-[01]\d-[0-3]\d(?![\d-])/.source;
const DATE_HEURE = `${/[12]\d{3}-[01]\d-[0-3]\d[T ]/.source}${HEURE}`;
const PROTEGE = new RegExp(`\\b(${UUID}|${DATE_HEURE}|${DATE}|${HEURE})`, 'i');

/** Au-delà, le texte est coupé avant d'être masqué (temps borné dans le navigateur). */
export const LONGUEUR_MAX = 8000;
export const MARQUE_TRONQUE = '… [tronqué]';

/** Coupe à LONGUEUR_MAX, en reculant jusqu'au début du mot ou du numéro coupé (rien de partiel). */
function tronquer(texte: string): string {
  if (texte.length <= LONGUEUR_MAX) return texte;
  let fin = LONGUEUR_MAX;
  while (fin > LONGUEUR_MAX - 64 && /[\w.+@ -]/.test(texte[fin - 1])) fin--;
  if (/[\uD800-\uDBFF]/.test(texte[fin - 1])) fin--;
  return texte.slice(0, fin) + MARQUE_TRONQUE;
}

function anonymiserMorceau(texte: string): string {
  let resultat = texte;
  for (const { motif, par } of REGLES) resultat = resultat.replace(motif, par);
  // Au moins 9 chiffres (téléphone, CNI…) : masqué ; un montant comme 9 000 000 reste lisible.
  return resultat.replace(NUMERO, (suite) => (suite.replace(/\D/g, '').length > 8 ? '[numero]' : suite));
}

/** Anonymise sans couper (exporté pour le test de durée) ; UUID et dates aux indices impairs. */
export function anonymiserSansTronquer(texte: string): string {
  return texte.replace(PARAMETRE, '').split(PROTEGE).map((morceau, i) => (i % 2 === 1 ? morceau : anonymiserMorceau(morceau))).join('');
}

export function anonymiser(texte: string): string {
  return anonymiserSansTronquer(tronquer(texte));
}

const sansParametres = (url: string) => anonymiser(url.replace(/[?#].*$/, ''));

function anonymiserDonnees(donnees?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (donnees === undefined) return undefined;
  return Object.fromEntries(Object.entries(donnees).map(([cle, valeur]) => {
    if (typeof valeur === 'string') return [cle, ADRESSES.has(cle) ? sansParametres(valeur) : anonymiser(valeur)];
    const simple = valeur === null || valeur === undefined || ['number', 'boolean'].includes(typeof valeur);
    return [cle, simple ? valeur : '[filtré]'];
  }));
}

export function nettoyerMiette(miette: Breadcrumb): Breadcrumb {
  return { ...miette, message: miette.message && anonymiser(miette.message), data: anonymiserDonnees(miette.data) };
}

export function nettoyerEvenement(evenement: ErrorEvent): ErrorEvent {
  const { user: _utilisateur, request, ...reste } = evenement;
  const valeurs = reste.exception?.values?.map((e) => ({ ...e, value: e.value && anonymiser(e.value) }));
  return {
    ...reste,
    message: reste.message && anonymiser(reste.message),
    exception: reste.exception && { ...reste.exception, values: valeurs },
    breadcrumbs: reste.breadcrumbs?.map(nettoyerMiette),
    extra: anonymiserDonnees(reste.extra),
    request: request && { url: request.url && sansParametres(request.url), method: request.method },
  };
}

type Reglages = { dsn?: string; environment?: string; release?: string };

async function lireReglages(): Promise<Reglages> {
  try {
    const reponse = await fetch('/sentry.json', { cache: 'no-store' });
    const json = reponse.ok && reponse.headers.get('content-type')?.includes('application/json');
    return json ? ((await reponse.json()) as Reglages) : {};
  } catch {
    return {};
  }
}

/** Démarre Sentry si /sentry.json donne un DSN ; true s'il est démarré. Ne lève jamais d'erreur. */
export async function lancerSentry(): Promise<boolean> {
  const { dsn, environment, release } = await lireReglages();
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: environment || undefined,
      release: release || undefined,
      sendDefaultPii: false,
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      beforeSend: nettoyerEvenement,
      beforeBreadcrumb: nettoyerMiette,
    });
    return true;
  } catch {
    return false;
  }
}
