import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * Aucune donnée personnelle vers Sentry : numéros de téléphone, plaques, numéros de châssis et de
 * pièces, e-mails et jetons sont masqués dans les messages, les exceptions et le fil d'Ariane ;
 * utilisateur, cookies, en-têtes, corps et paramètres des requêtes sont retirés.
 */
const MASQUES: readonly [RegExp, string][] = [
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[jeton]'],
  [/Bearer\s+[\w.~+/-]+=*/gi, 'Bearer [jeton]'],
  // Ancrée en début de mot et bornée : temps linéaire, même sur un long texte sans « @ ».
  [/(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}\.[\w.-]{1,190}/g, '[email]'],
  // Numéro de châssis (VIN) : 17 caractères, sans I, O ni Q, avec lettres et chiffres.
  [/\b(?=[A-HJ-NPR-Z0-9]{0,16}\d)(?=[A-HJ-NPR-Z0-9]{0,16}[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\b/gi, '[chassis]'],
  // Plaques sénégalaises : DK-1234-AB, AA-123-BC, DK 1234 A ; en minuscules, sans espace (dk-1234-ab).
  [/\b[A-Z]{2}[ -]?\d{3,4}[ -]?[A-Z]{1,2}\b/g, '[plaque]'],
  [/\b[a-z]{2}-?\d{3,4}-?[a-z]{1,2}\b/gi, '[plaque]'],
  // Passeport et pièces : une ou deux lettres puis 7 ou 8 chiffres.
  [/\b[A-Z]{1,2}\d{7,8}\b/g, '[piece]'],
];

/**
 * Suite de chiffres et de séparateurs, entière (ni lettre ni chiffre autour) : un numéro si elle
 * compte au moins 9 chiffres. Les montants (6 000 000) restent lisibles.
 */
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

/** Au-delà, le texte est coupé avant d'être masqué (temps borné sur le fil JS). */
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

/** Masque un texte sans le couper (exporté pour le test de durée). */
export function masquerSansTronquer(texte: string): string {
  // split avec un groupe : morceaux libres aux indices pairs, UUID / dates aux indices impairs.
  return texte
    .replace(PARAMETRE, '')
    .split(PROTEGE)
    .map((morceau, i) => (i % 2 === 1 ? morceau : masquerMorceau(morceau)))
    .join('');
}

function masquerMorceau(texte: string): string {
  const resultat = MASQUES.reduce((t, [motif, remplacement]) => t.replace(motif, remplacement), texte);
  // Téléphones, CNI (13 chiffres)… ; les montants (6 000 000) restent lisibles.
  return resultat.replace(NUMERO, (suite) => (suite.replace(/\D/g, '').length >= 9 ? '[numero]' : suite));
}

export function masquer(texte: string): string {
  return masquerSansTronquer(tronquer(texte));
}

/** Adresse sans paramètres (?…) ni fragment, et masquée. */
export function masquerUrl(url: string): string {
  return masquer(url.split(/[?#]/)[0]);
}

function masquerValeurs(valeurs: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!valeurs) return valeurs;
  const resultat: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (typeof valeur === 'string') resultat[cle] = ADRESSES.has(cle) ? masquerUrl(valeur) : masquer(valeur);
    else if (typeof valeur === 'number' || typeof valeur === 'boolean' || valeur == null) resultat[cle] = valeur;
    else resultat[cle] = '[filtré]';
  }
  return resultat;
}

export function filtrerFilAriane(miette: Breadcrumb): Breadcrumb {
  if (miette.message) miette.message = masquer(miette.message);
  miette.data = masquerValeurs(miette.data);
  return miette;
}

export function filtrerEvenement(evenement: ErrorEvent): ErrorEvent {
  delete evenement.user;
  if (evenement.message) evenement.message = masquer(evenement.message);
  for (const exception of evenement.exception?.values ?? []) {
    if (exception.value) exception.value = masquer(exception.value);
  }
  evenement.breadcrumbs = evenement.breadcrumbs?.map(filtrerFilAriane);
  evenement.extra = masquerValeurs(evenement.extra);
  if (evenement.request) {
    evenement.request = { url: evenement.request.url ? masquerUrl(evenement.request.url) : undefined, method: evenement.request.method };
  }
  return evenement;
}
