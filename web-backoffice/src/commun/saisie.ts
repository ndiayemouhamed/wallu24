/** Téléphone saisi librement (« 77 412 08 15 », « +221 33 951 20 14 ») → E.164. Sénégal par défaut. */
export function versE164(saisie: string, indicatif = '221'): string {
  const chiffres = saisie.replace(/[^\d+]/g, '');
  if (chiffres.startsWith('+')) return chiffres;
  if (chiffres.startsWith('00')) return `+${chiffres.slice(2)}`;
  return `+${indicatif}${chiffres}`;
}

export const E164 = /^\+[1-9][0-9]{7,14}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Champs vides → absents ; facultatifs vides → null. */
export function nettoyer<T extends Record<string, unknown>>(v: T, facultatifs: (keyof T)[] = []): T {
  const r: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    const t = typeof val === 'string' ? val.trim() : val;
    if (t === '' || t === undefined) { if (facultatifs.includes(k as keyof T)) r[k] = null; }
    else r[k] = t;
  }
  return r as T;
}

export function dateCourte(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar' });
}
