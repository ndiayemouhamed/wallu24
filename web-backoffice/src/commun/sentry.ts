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
  { motif: /[\w.+-]+@[\w-]+\.[\w.-]+/g, par: '[email]' },
  { motif: /\b(?=[A-HJ-NPR-Z0-9]*\d)(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\b/g, par: '[chassis]' },
  { motif: /\b[A-Z]{2}[ -]?\d{3,4}[ -]?[A-Z]{1,2}\b/g, par: '[plaque]' },
  { motif: /\b[A-Z]{1,2}\d{7,8}\b/g, par: '[piece]' },
];

export function anonymiser(texte: string): string {
  let resultat = texte;
  for (const { motif, par } of REGLES) resultat = resultat.replace(motif, par);
  // Au moins 9 chiffres (téléphone, CNI…) : masqué ; un montant comme 9 000 000 reste lisible.
  return resultat.replace(/(?:\+|\b00)?\d[\d .-]{7,}\d/g, (suite) => (suite.replace(/\D/g, '').length > 8 ? '[numero]' : suite));
}

const sansParametres = (url: string) => anonymiser(url.replace(/[?#].*$/, ''));

function anonymiserDonnees(donnees?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (donnees === undefined) return undefined;
  return Object.fromEntries(Object.entries(donnees).map(([cle, valeur]) => {
    if (typeof valeur === 'string') return [cle, cle === 'url' ? sansParametres(valeur) : anonymiser(valeur)];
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
