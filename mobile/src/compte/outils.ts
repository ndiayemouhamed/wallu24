import type { Panne } from '../api/client';
/**
 * Code secret trop simple : six chiffres identiques (« 111111 ») ou qui se suivent
 * (« 123456 », « 654321 »). Même règle que le serveur à l'inscription.
 */
export function codeTropSimple(code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const c = [...code].map(Number);
  const pas = c.slice(1).map((n, i) => n - c[i]);
  return pas.every((p) => p === 0) || pas.every((p) => p === 1) || pas.every((p) => p === -1);
}

/** Phrase à montrer au client pour un échec d'appel des paramètres du compte. */
export function messagePanne(p: Panne): string {
  if (p.type === 'reseau') return 'Pas de connexion internet. Réessayez.';
  if (p.type === 'attente') return `Trop d'essais. Réessayez dans ${Math.ceil(p.secondes / 60)} min.`;
  if (p.type === 'saisie' && p.probleme.code === 'CODE_SECRET_INCORRECT') return 'Code secret incorrect. Après 3 erreurs, le compte est bloqué 15 minutes.';
  if (p.type === 'saisie') return p.probleme.detail ?? 'Vérifiez votre saisie.';
  return `Un problème de notre côté. Réessayez (référence ${p.reference}).`;
}

/** Lien WhatsApp (wa.me) : numéro sans « + », message prérempli. */
export function lienWhatsapp(numero: string, message: string): string {
  return `https://wa.me/${numero.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

/** Message envoyé aux proches, avec le code à saisir dans Paramètres › Code promo. */
export function messageInvitation(code: string): string {
  return `J'assure ma voiture avec Walloo24 : on compare les prix des assureurs et on paie par Wave ou Orange Money. `
    + `Inscris-toi et entre mon code ${code} dans Paramètres › Code promo.`;
}
