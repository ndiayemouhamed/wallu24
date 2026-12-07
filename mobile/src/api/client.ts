import createClient from 'openapi-fetch';
import { coffreAppareil, type Coffre } from '../session/coffre';
import { SuiviReseau } from './reseau';
import type { components, paths } from './schema';

export type Probleme = components['schemas']['Probleme'];
export type Branche = components['schemas']['Branche'];
export type Compagnie = components['schemas']['CompagnieResume'];
export type Jetons = components['schemas']['Jetons'];
export type Moi = components['schemas']['Moi'];
export type Devis = components['schemas']['Devis'];
export type TypePiece = components['schemas']['TypePiece'];
export type Paiement = components['schemas']['Paiement'];
export type MoyenPaiement = components['schemas']['MoyenPaiement'];
export type Contrat = components['schemas']['Contrat'];
export type Objet = components['schemas']['Objet'];
export type ObjetDemande = components['schemas']['ObjetDemande'];

/**
 * URL de l'API : EXPO_PUBLIC_API_URL (https://api.<domaine> pour l'application installée,
 * /api pour la version web servie par nginx), sinon le backend local.
 */
export const URL_API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

/**
 * Session du client : access token (15 min) en mémoire, refresh token dans le coffre de l'appareil.
 * Ajoute le jeton aux requêtes et, sur un 401, fait une rotation (une seule à la fois) puis retente.
 */
export class Session {
  private accessToken: string | null = null;
  private enCours: Promise<boolean> | null = null;
  /** Appelé quand le serveur refuse la session (compte suspendu, session fermée) : l'écran repasse en anonyme. */
  surFermeture: (() => void) | null = null;

  constructor(
    readonly baseUrl: string,
    private readonly fetchFn: (r: Request) => Promise<Response>,
    private readonly coffre: Coffre,
  ) {}

  async enregistrer(jetons: Jetons | null): Promise<void> {
    this.accessToken = jetons?.accessToken ?? null;
    await this.coffre.ecrire(jetons?.refreshToken ?? null);
  }

  refreshToken(): Promise<string | null> {
    return this.coffre.lire();
  }

  /** Jeton d'accès courant, pour un téléchargement fait hors du client (attestation PDF). */
  jeton(): string | null {
    return this.accessToken;
  }

  connectee(): boolean {
    return this.accessToken !== null;
  }

  rafraichir(): Promise<boolean> {
    if (!this.enCours) this.enCours = this.rotation().finally(() => { this.enCours = null; });
    return this.enCours;
  }

  private async rotation(): Promise<boolean> {
    const refreshToken = await this.coffre.lire();
    if (!refreshToken) return false;
    let rep: Response;
    try {
      rep = await this.fetchFn(new Request(`${this.baseUrl}/auth/refresh`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
      }));
    } catch {
      return false; // pas de réseau : on garde le refresh token pour plus tard
    }
    if (!rep.ok) {
      const ouverte = this.accessToken !== null;
      await this.enregistrer(null);
      if (ouverte) this.surFermeture?.();
      return false;
    }
    await this.enregistrer((await rep.json()) as Jetons);
    return true;
  }

  readonly fetch = async (requete: Request): Promise<Response> => {
    const envoyer = () => {
      const r = requete.clone();
      if (this.accessToken) r.headers.set('Authorization', `Bearer ${this.accessToken}`);
      return this.fetchFn(r);
    };
    const rep = await envoyer();
    const chemin = new URL(requete.url, 'https://local').pathname;
    if (rep.status !== 401 || chemin.includes('/auth/') || chemin.includes('/inscriptions')) return rep;
    return (await this.rafraichir()) ? envoyer() : rep;
  };
}

export function creerApi(baseUrl = URL_API, fetchFn: (r: Request) => Promise<Response> = (r) => fetch(r), coffre: Coffre = coffreAppareil) {
  const reseau = new SuiviReseau();
  const session = new Session(baseUrl, reseau.surveiller(fetchFn), coffre);
  const client = createClient<paths>({ baseUrl, fetch: session.fetch });
  return { session, client, reseau };
}
export type Api = ReturnType<typeof creerApi>;
export type ClientApi = Api['client'];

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
  if (rep.response.ok) return { ok: true, donnees: rep.data as T }; // 204 : pas de corps
  const statut = rep.response.status;
  const probleme = (rep.error ?? null) as Probleme | null;
  if (statut === 429) {
    const s = Number(rep.response.headers.get('Retry-After'));
    return { ok: false, panne: { type: 'attente', secondes: Number.isFinite(s) && s > 0 ? s : 60 } };
  }
  // Erreurs que l'écran explique au client (champ invalide, code faux, numéro déjà inscrit…).
  if ([400, 401, 409, 422].includes(statut) && probleme) return { ok: false, panne: { type: 'saisie', probleme } };
  return { ok: false, panne: { type: 'serveur', reference: referenceCourte(probleme) } };
}
