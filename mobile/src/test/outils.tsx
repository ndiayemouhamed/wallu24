import { renderRouter } from 'expo-router/testing-library';
import { Stack } from 'expo-router';
import { creerClient } from '../api/client';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSimulation } from '../simulation/ContexteSimulation';
import Accueil from '../app/index';
import Bientot from '../app/bientot';
import ChoixBranche from '../app/simulation/branche';
import ChoixCategorie from '../app/simulation/categorie';
import Vehicule from '../app/simulation/vehicule';
import Formules from '../app/simulation/formules';

export const json = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json', ...entetes } });

type Route = (r: Request) => Response | Promise<Response>;
/** Faux backend : « GET /branches » → réponse ; enregistre les appels. */
export function fauxServeur(routes: Record<string, Route>) {
  const appels: { methode: string; chemin: string; corps?: unknown }[] = [];
  const fetchFn = (async (entree: RequestInfo | URL, init?: RequestInit) => {
    const r = entree instanceof Request ? entree : new Request(entree, init);
    const chemin = new URL(r.url).pathname;
    appels.push({ methode: r.method, chemin, corps: r.method === 'GET' ? undefined : await r.clone().json().catch(() => undefined) });
    const g = routes[`${r.method} ${chemin}`];
    return g ? g(r) : json({ status: 404, code: 'RESSOURCE_INTROUVABLE' }, 404);
  }) as typeof fetch;
  return { fetchFn, appels };
}

export const BRANCHES = [{ id: 1, type: 'AUTO', libelle: 'Automobile' }];
export const COMPAGNIES = [{ code: 'AXA', nom: 'AXA Sénégal' }, { code: 'NSIA', nom: 'NSIA Sénégal' }];

export function rendreApp(fetchFn: typeof fetch, initialUrl = '/') {
  const client = creerClient('http://test', fetchFn);
  function Disposition() {
    return (
      <FournisseurApi client={client}>
        <FournisseurSimulation>
          <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
        </FournisseurSimulation>
      </FournisseurApi>
    );
  }
  return renderRouter({
    _layout: Disposition, index: Accueil, bientot: Bientot,
    'simulation/branche': ChoixBranche, 'simulation/categorie': ChoixCategorie, 'simulation/vehicule': Vehicule, 'simulation/formules': Formules,
  }, { initialUrl });
}
