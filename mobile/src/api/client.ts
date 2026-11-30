import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type Probleme = components['schemas']['Probleme'];
export type Branche = components['schemas']['Branche'];
export type Compagnie = components['schemas']['CompagnieResume'];

/**
 * URL de l'API : EXPO_PUBLIC_API_URL (https://api.<domaine> pour l'application installée,
 * /api pour la version web servie par nginx), sinon le backend local.
 */
export const URL_API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

export function creerClient(baseUrl = URL_API, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  return createClient<paths>({ baseUrl, fetch: fetchFn });
}
export type ClientApi = ReturnType<typeof creerClient>;

/** Ce que l'écran doit montrer quand un appel échoue (écrans d'erreur V3). */
export type Panne =
  | { type: 'reseau' }
  | { type: 'attente'; secondes: number }
  | { type: 'saisie'; probleme: Probleme }
  | { type: 'serveur'; reference: string };

/** Référence courte à communiquer au support (« 7F3A-21C9 »). */
export function referenceCourte(p?: Partial<Probleme> | null): string {
  const brut = (p?.instance ?? '').replace(/[^0-9a-f]/gi, '').slice(-8).toUpperCase();
  const r = brut.length === 8 ? brut : Math.floor(Math.random() * 0xffffffff).toString(16).toUpperCase().padStart(8, '0');
  return `${r.slice(0, 4)}-${r.slice(4)}`;
}

/** Appelle l'API et range l'échec dans une Panne ; ne lève jamais. */
export async function appeler<T>(appel: () => Promise<{ data?: T; error?: unknown; response: Response }>): Promise<{ ok: true; donnees: T } | { ok: false; panne: Panne }> {
  let rep: Awaited<ReturnType<typeof appel>>;
  try {
    rep = await appel();
  } catch {
    return { ok: false, panne: { type: 'reseau' } };
  }
  if (rep.data !== undefined && rep.response.ok) return { ok: true, donnees: rep.data };
  const statut = rep.response.status;
  const probleme = (rep.error ?? null) as Probleme | null;
  if (statut === 429) {
    const s = Number(rep.response.headers.get('Retry-After'));
    return { ok: false, panne: { type: 'attente', secondes: Number.isFinite(s) && s > 0 ? s : 60 } };
  }
  if ((statut === 400 || statut === 422) && probleme) return { ok: false, panne: { type: 'saisie', probleme } };
  return { ok: false, panne: { type: 'serveur', reference: referenceCourte(probleme) } };
}
