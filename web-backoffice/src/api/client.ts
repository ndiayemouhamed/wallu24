import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type Probleme = components['schemas']['Probleme'];
export type Moi = components['schemas']['Moi'];
export type Jetons = components['schemas']['Jetons'];
export type ClientApi = ReturnType<typeof createClient<paths>>;

/**
 * Le refresh token est gardé le temps de l'onglet (sessionStorage) pour survivre à un
 * rechargement ; l'access token (15 min) ne vit qu'en mémoire.
 */
const CLE_REFRESH = 'walloo24.refresh';

export class Session {
  private accessToken: string | null = null;
  private enCours: Promise<boolean> | null = null;
  private auditeurs = new Set<() => void>();

  constructor(
    readonly baseUrl: string,
    private readonly fetchFn: (r: Request) => Promise<Response>,
  ) {}

  enregistrer(jetons: Jetons | null): void {
    this.accessToken = jetons?.accessToken ?? null;
    if (jetons) sessionStorage.setItem(CLE_REFRESH, jetons.refreshToken);
    else sessionStorage.removeItem(CLE_REFRESH);
  }

  refreshToken(): string | null {
    return sessionStorage.getItem(CLE_REFRESH);
  }

  /** Prévenu quand la session ne peut plus être prolongée (refresh refusé). */
  surPerte(rappel: () => void): () => void {
    this.auditeurs.add(rappel);
    return () => this.auditeurs.delete(rappel);
  }

  /** Une seule rotation à la fois, même si plusieurs requêtes reçoivent 401 ensemble. */
  rafraichir(): Promise<boolean> {
    if (!this.enCours) {
      this.enCours = this.rotation().finally(() => {
        this.enCours = null;
      });
    }
    return this.enCours;
  }

  private async rotation(): Promise<boolean> {
    const refreshToken = this.refreshToken();
    if (!refreshToken) return false;
    const rep = await this.fetchFn(
      new Request(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }),
    );
    if (!rep.ok) {
      this.enregistrer(null);
      this.auditeurs.forEach((a) => a());
      return false;
    }
    this.enregistrer((await rep.json()) as Jetons);
    return true;
  }

  /** fetch passé à openapi-fetch : ajoute le jeton, et retente une fois après rotation sur 401. */
  readonly fetch = async (requete: Request): Promise<Response> => {
    const envoyer = () => {
      const r = requete.clone();
      if (this.accessToken) r.headers.set('Authorization', `Bearer ${this.accessToken}`);
      return this.fetchFn(r);
    };
    const rep = await envoyer();
    const chemin = new URL(requete.url, 'https://local').pathname;
    if (rep.status !== 401 || chemin.includes('/auth/') || !this.refreshToken()) return rep;
    return (await this.rafraichir()) ? envoyer() : rep;
  };
}

export function creerApi(baseUrl = '/api', fetchFn: (r: Request) => Promise<Response> = (r) => fetch(r)) {
  const session = new Session(baseUrl, fetchFn);
  const client = createClient<paths>({ baseUrl, fetch: session.fetch });
  return { session, client };
}

export type Api = ReturnType<typeof creerApi>;
