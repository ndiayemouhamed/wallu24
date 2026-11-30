import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp, VOITURE } from './outils';

// Un fichier par écran, le test qui navigue en dernier (le routeur garde son état après une navigation).
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

const GARANTIES = [
  { code: 'RC', libelle: 'Responsabilité civile', obligatoire: true },
  { code: 'VOL', libelle: 'Vol', obligatoire: false },
  { code: 'INC', libelle: 'Incendie', obligatoire: false },
];
it('garde la RC, ajoute le vol et compare', async () => {
  const { fetchFn, appels } = fauxServeur({ ...routes, 'GET /branches/1/garanties': () => json(GARANTIES) });
  const r = await rendreApp(fetchFn, '/simulation/garanties', VOITURE);
  const rc = await screen.findByTestId('garantie-RC');
  expect(rc.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
  await fireEvent.press(rc);
  expect(screen.getByTestId('garantie-RC').props.accessibilityState.checked).toBe(true);
  await fireEvent.press(screen.getByTestId('garantie-VOL'));
  await fireEvent.press(screen.getByTestId('comparer-perso'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/offres'));
  await screen.findByTestId('total-ALLIANZ');
  expect(appels.find((a) => a.chemin === '/simulations/auto')?.corps).toMatchObject({ garanties: ['RC', 'VOL'] });
});
