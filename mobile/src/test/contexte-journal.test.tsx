import { render, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { creerApi } from '../api/client';
import { FournisseurApi } from '../api/ContexteApi';
import { coffreMemoire } from '../session/coffre';
import { FournisseurJournal, useAppareil, useJournal } from '../suivi/ContexteJournal';
import { fauxServeur } from './outils';

let mockChemin = '/simulation/offres';
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), usePathname: () => mockChemin }));
const mockCoffre = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (cle: string) => mockCoffre.get(cle) ?? null,
  setItemAsync: async (cle: string, valeur: string) => { mockCoffre.set(cle, valeur); },
}));

describe('Journal des parcours dans l’application', () => {
  it('note les écrans vus et les étapes, et envoie le lot quand l’application passe en arrière-plan', async () => {
    let surChangement: (etat: AppStateStatus) => void = () => undefined;
    const retrait = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, f) => { surChangement = f as typeof surChangement; return { remove: retrait } as never; });
    const { fetchFn, appels } = fauxServeur({ 'POST /evenements': () => new Response(null, { status: 202 }) });
    let appareil: Promise<string | null> = Promise.resolve(null);
    function Sonde() {
      const noter = useJournal();
      appareil = useAppareil();
      noter('offre_choisie', { compagnie: 'AXA' });
      return null;
    }
    const { rerender, unmount } = await render(
      <FournisseurApi api={creerApi('http://test', fetchFn, coffreMemoire())}><FournisseurJournal><Sonde /></FournisseurJournal></FournisseurApi>,
    );
    mockChemin = '/souscription/pieces/42';
    await rerender(<FournisseurApi api={creerApi('http://test', fetchFn, coffreMemoire())}><FournisseurJournal><Sonde /></FournisseurJournal></FournisseurApi>);

    surChangement('active');
    expect(appels).toHaveLength(0);
    surChangement('background');
    await waitFor(() => expect(appels).toHaveLength(1));
    const corps = appels[0].corps as { plateforme: string; appareil: string; evenements: { nom: string; ecran?: string }[] };
    expect(corps.plateforme).toBe('ios');
    expect(corps.evenements.map((e) => e.nom)).toContain('ecran_vu');
    expect(corps.evenements.map((e) => e.nom)).toContain('offre_choisie');
    expect(await appareil).toBe(corps.appareil);
    expect(mockCoffre.get('walloo24.appareil')).toBe(corps.appareil);
    await unmount();
    expect(retrait).toHaveBeenCalled();
  });

  it('ne fait rien sans fournisseur (tests d’écrans)', async () => {
    let appareil: Promise<string | null> | null = null;
    function Sonde() { useJournal()('simulation_lancee'); appareil = useAppareil(); return null; }
    await render(<Sonde />);
    expect(await appareil).toBeNull();
  });
});
