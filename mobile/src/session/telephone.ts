/** « 77 412 08 15 » → « +221774120815 » ; null si ce n'est pas un numéro valable. */
export function versE164(saisie: string, indicatif = '221'): string | null {
  const brut = saisie.trim();
  let chiffres = brut.replace(/\D/g, '');
  if (brut.startsWith('00')) chiffres = chiffres.slice(2);
  else if (!brut.startsWith('+') && !(chiffres.startsWith(indicatif) && chiffres.length > 9)) chiffres = indicatif + chiffres;
  const e164 = `+${chiffres}`;
  if (indicatif === '221' && e164.startsWith('+221')) return /^\+221[37][0-9]{8}$/.test(e164) ? e164 : null;
  return /^\+[1-9][0-9]{7,14}$/.test(e164) ? e164 : null;
}

/** Saisie en cours : « 774120815 » → « 77 412 08 15 ». */
export function formaterNumero(saisie: string): string {
  const c = saisie.replace(/\D/g, '').slice(0, 9);
  return [c.slice(0, 2), c.slice(2, 5), c.slice(5, 7), c.slice(7, 9)].filter(Boolean).join(' ');
}

/** « +221774120815 » → « 77 412 08 15 » (les autres pays restent tels quels). */
export function numeroLisible(telephone?: string | null): string {
  if (!telephone) return '';
  return telephone.startsWith('+221') ? formaterNumero(telephone.slice(4)) : telephone;
}
