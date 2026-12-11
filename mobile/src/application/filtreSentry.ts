import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * Aucune donnée personnelle vers Sentry : numéros de téléphone, plaques, numéros de châssis et de
 * pièces, e-mails et jetons sont masqués dans les messages, les exceptions et le fil d'Ariane ;
 * utilisateur, cookies, en-têtes, corps et paramètres des requêtes sont retirés.
 */
const MASQUES: readonly [RegExp, string][] = [
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[jeton]'],
  [/Bearer\s+[\w.~+/-]+=*/gi, 'Bearer [jeton]'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  // Numéro de châssis (VIN) : 17 caractères, sans I, O ni Q.
  [/\b(?=[A-HJ-NPR-Z0-9]*\d)(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\b/g, '[chassis]'],
  // Plaques sénégalaises : DK-1234-AB, AA-123-BC, DK 1234 A…
  [/\b[A-Z]{2}[ -]?\d{3,4}[ -]?[A-Z]{1,2}\b/g, '[plaque]'],
  // Passeport et pièces : une ou deux lettres puis 7 ou 8 chiffres.
  [/\b[A-Z]{1,2}\d{7,8}\b/g, '[piece]'],
];

/** Suite de chiffres et de séparateurs : un numéro si elle compte au moins 9 chiffres. */
const NUMERO = /(?:\+|\b00)?\d[\d .-]{7,}\d/g;

export function masquer(texte: string): string {
  const resultat = MASQUES.reduce((t, [motif, remplacement]) => t.replace(motif, remplacement), texte);
  // Téléphones, CNI (13 chiffres)… ; les montants (6 000 000) restent lisibles.
  return resultat.replace(NUMERO, (suite) => (suite.replace(/\D/g, '').length >= 9 ? '[numero]' : suite));
}

/** Adresse sans paramètres (?…) ni fragment, et masquée. */
export function masquerUrl(url: string): string {
  return masquer(url.split(/[?#]/)[0]);
}

function masquerValeurs(valeurs: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!valeurs) return valeurs;
  const resultat: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (typeof valeur === 'string') resultat[cle] = cle === 'url' ? masquerUrl(valeur) : masquer(valeur);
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
