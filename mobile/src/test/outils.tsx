import { renderRouter } from 'expo-router/testing-library';
import { Stack } from 'expo-router';
import { creerApi } from '../api/client';
import { coffreMemoire } from '../session/coffre';
import { FournisseurSession } from '../session/ContexteSession';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSimulation } from '../simulation/ContexteSimulation';
import Accueil from '../app/index';
import Bientot from '../app/bientot';
import ChoixBranche from '../app/simulation/branche';
import ChoixCategorie from '../app/simulation/categorie';
import Vehicule from '../app/simulation/vehicule';
import Formules from '../app/simulation/formules';
import Offres from '../app/simulation/offres';
import AucuneOffre from '../app/simulation/aucune-offre';
import ChoixGaranties from '../app/simulation/garanties';
import { REPONSES_VIDES, type Reponses } from '../simulation/regles';
import Inscription from '../app/compte/inscription';
import CodeRecu from '../app/compte/code';
import CodeSecret from '../app/compte/code-secret';
import Connexion from '../app/compte/connexion';
import MonCompte from '../app/compte/index';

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

export function rendreApp(fetchFn: typeof fetch, initialUrl = '/', initial: Reponses = REPONSES_VIDES) {
  const api = creerApi('http://test', (r) => fetchFn(r), coffreMemoire());
  function Disposition() {
    return (
      <FournisseurApi api={api}>
        <FournisseurSession>
        <FournisseurSimulation initial={initial}>
          <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
        </FournisseurSimulation>
        </FournisseurSession>
      </FournisseurApi>
    );
  }
  return renderRouter({
    _layout: Disposition, index: Accueil, bientot: Bientot,
    'simulation/branche': ChoixBranche, 'simulation/categorie': ChoixCategorie, 'simulation/vehicule': Vehicule, 'simulation/formules': Formules,
    'compte/inscription': Inscription, 'compte/code': CodeRecu, 'compte/code-secret': CodeSecret, 'compte/connexion': Connexion, 'compte/index': MonCompte,
    'simulation/offres': Offres, 'simulation/aucune-offre': AucuneOffre, 'simulation/garanties': ChoixGaranties,
  }, { initialUrl });
}

/** Réponses d'une voiture prête à être tarifée (étape 1 remplie). */
export const VOITURE: Reponses = {
  ...REPONSES_VIDES, brancheId: 1, categorie: 1, annee: '2018', carburant: 'ESSENCE', cv: 8,
  valeurNeuve: '8\u202f000\u202f000', valeurDeclaree: '6\u202f000\u202f000',
};

const LIB: Record<string, string> = { RC: 'Responsabilité civile', VOL: 'Vol', BDG: 'Bris de glace', INC: 'Incendie', PJ: 'Défense et recours' };
/**
 * Faux calcul : prime = 1 000 F par garantie et par mois × coefficient de la compagnie ;
 * NSIA n'accorde pas le bris de glace (offre incomplète).
 */
export function fauxCalcul(r: Request): Promise<Response> {
  return r.clone().json().then((q: { garanties: string[]; dureeMois: number; dateDebut: string }) => {
    const coef: Record<string, number> = { ALLIANZ: 1, AXA: 1.1, NSIA: 1.2 };
    const offres = Object.entries(coef).map(([code, k]) => {
      const lignes = q.garanties.map((g) => (code === 'NSIA' && g === 'BDG'
        ? { garantie: { code: g, libelle: LIB[g] }, statut: 'NON_ACCORDEE' }
        : { garantie: { code: g, libelle: LIB[g] }, statut: 'ACCORDEE', montant: Math.round(1000 * q.dureeMois * k) }));
      const total = lignes.reduce((t, l) => t + (l.montant ?? 0), 0);
      return { compagnie: { code, nom: code === 'ALLIANZ' ? 'Allianz' : code }, lignes, totalPrimeGaranties: total, frais: [], totalFrais: 0, totalPrime: total, complete: lignes.every((l) => l.statut === 'ACCORDEE') };
    });
    return json({ calculeLe: '2026-11-30T10:00:00Z', dateDebut: q.dateDebut, dureeMois: q.dureeMois, devise: 'XOF', offres });
  });
}

export const JETONS = { accessToken: 'acces', typeJeton: 'Bearer', expireDans: 900, refreshToken: 'r'.repeat(40), refreshExpireDans: 604800 };
export const MOI_CLIENT = { id: '00000000-0000-4000-8000-000000000001', telephone: '+221774120815', prenom: 'Karim', nom: 'Sy', profils: ['CLIENT'], permissions: [] };
