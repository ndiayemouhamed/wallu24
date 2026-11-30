import type { Jetons, Moi } from '../api/client';

type Gestionnaire = (r: Request, corps: unknown) => Response | Promise<Response>;

export const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' } });

export const jetons = (n = 1): Jetons => ({
  accessToken: `acces-${n}`, typeJeton: 'Bearer', expireDans: 900,
  refreshToken: `refresh-${n}-${'x'.repeat(40)}`, refreshExpireDans: 604800,
});

export const MOI_PLATEFORME: Moi = { id: '00000000-0000-0000-0000-000000000001', login: 'awa.ndiaye', profils: ['ADMIN_PLATEFORME'], permissions: ['48gco', '37mc'] };

/** Faux backend : « POST /auth/login » → gestionnaire ; garde la trace des appels. */
export function fauxServeur(routes: Record<string, Gestionnaire>) {
  const appels: { methode: string; chemin: string; auth: string | null; query: URLSearchParams; corps?: unknown }[] = [];
  const fetchFn = async (r: Request) => {
    const chemin = new URL(r.url).pathname.replace(/^\/api/, '');
    const url = new URL(r.url);
    appels.push({ methode: r.method, chemin, auth: r.headers.get('Authorization'), query: url.searchParams });
    const g = routes[`${r.method} ${chemin}`] ?? Object.entries(routes).find(([cle]) => {
      const [m, motif] = cle.split(' ');
      return m === r.method && new RegExp(`^${motif.replace(/:[a-z]+/g, '[^/]+')}$`).test(chemin);
    })?.[1];
    const corps = r.method === 'GET' ? undefined : await r.clone().json().catch(() => undefined);
    appels[appels.length - 1].corps = corps;
    return g ? g(r, corps) : json({ code: 'RESSOURCE_INTROUVABLE', status: 404, title: 'x', type: 'urn:x' }, 404);
  };
  return { fetchFn, appels };
}
