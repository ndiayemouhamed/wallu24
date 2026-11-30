import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp, VOITURE } from './outils';

// Un fichier par écran, le test qui navigue en dernier (le routeur garde son état après une navigation).
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

it('compare les offres de la formule choisie', async () => {
  const { fetchFn } = fauxServeur(routes);
  const r = await rendreApp(fetchFn, '/simulation/formules', VOITURE);
  await screen.findByTestId('prix-SERENITE');
  await fireEvent.press(screen.getByTestId('formule-SERENITE'));
  await fireEvent.press(screen.getByTestId('comparer'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/offres'));
  expect(await screen.findByTestId('total-ALLIANZ')).toHaveTextContent('60\u202f000 F');
});
