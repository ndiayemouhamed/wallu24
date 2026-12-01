import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };

it('le bouton central de la barre lance la simulation', async () => {
  const r = await rendreApp(fauxServeur(routes).fetchFn);
  await fireEvent.press(await screen.findByTestId('simuler'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/branche'));
});
