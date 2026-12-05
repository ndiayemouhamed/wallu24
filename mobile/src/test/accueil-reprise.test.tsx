import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { memoireTest } from '../application/stockage';
import { REPONSES_VIDES } from '../simulation/regles';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp, VOITURE } from './outils';

const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };
const brouillon = (etape: string) => JSON.stringify({ reponses: VOITURE, etape, enregistreLe: new Date().toISOString() });

describe('Reprendre ma simulation', () => {
  it('rien à reprendre : pas de carte', async () => {
    await rendreApp(fauxServeur(routes).fetchFn);
    await screen.findByLabelText('Logo AXA Sénégal');
    expect(screen.queryByTestId('reprendre-simulation')).toBeNull();
  });
  it('« × » efface la simulation gardée', async () => {
    const memoire = memoireTest(brouillon('/simulation/vehicule'));
    await rendreApp(fauxServeur(routes).fetchFn, '/', REPONSES_VIDES, null, memoire);
    expect(await screen.findByText(/Essence · 8 CV · 6\s000\s000\sF/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('oublier-simulation'));
    await waitFor(() => expect(screen.queryByTestId('reprendre-simulation')).toBeNull());
    expect(memoire.valeur()).toBe('');
  });
  it('reprend à l’étape où le client s’était arrêté, avec ses réponses', async () => {
    const memoire = memoireTest(brouillon('/simulation/formules'));
    const r = await rendreApp(fauxServeur(routes).fetchFn, '/', REPONSES_VIDES, null, memoire);
    await fireEvent.press(await screen.findByText('Reprendre ma simulation'));
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/formules'));
    expect(await screen.findAllByText(/AXA|Allianz|NSIA/)).toBeTruthy();
  });
});

it('chaque étape de la simulation est gardée sur le téléphone', async () => {
  jest.useFakeTimers();
  const memoire = memoireTest();
  await rendreApp(fauxServeur(routes).fetchFn, '/simulation/formules', VOITURE, null, memoire);
  await waitFor(() => { jest.advanceTimersByTime(600); expect(memoire.valeur()).toContain('"etape":"/simulation/formules"'); });
});
