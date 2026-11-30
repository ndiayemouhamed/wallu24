import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp, VOITURE } from './outils';

// Un fichier par écran, le test qui navigue en dernier (le routeur garde son état après une navigation).
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

it("classe les offres, marque la moins chère et explique l'offre incomplète", async () => {
  const { fetchFn, appels } = fauxServeur(routes);
  await rendreApp(fetchFn, '/simulation/offres', VOITURE);
  expect(await screen.findByTestId('total-ALLIANZ')).toHaveTextContent('36\u202f000 F');
  expect(screen.getByTestId('total-AXA')).toHaveTextContent('39\u202f600 F');
  expect(screen.getByText('Moins cher')).toBeTruthy();
  expect(screen.getByText('Sans bris de glace')).toBeTruthy();
  expect(screen.getByText(/Bris de glace : pas couvert par NSIA/)).toBeTruthy();
  const ordre = screen.getAllByTestId(/^offre-/).map((e) => e.props.testID);
  expect(ordre).toEqual(['offre-ALLIANZ', 'offre-AXA', 'offre-NSIA']);
  expect(appels.find((a) => a.chemin === '/simulations/auto')?.corps).toMatchObject({ garanties: ['RC', 'VOL', 'BDG'] });
});
