import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

it("signale les réponses manquantes, puis passe à l'étape 2 avec les réponses gardées", async () => {
  const { fetchFn, appels } = fauxServeur(routes);
  const r = await rendreApp(fetchFn, '/simulation/vehicule');
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('2 réponses à corriger')).toBeTruthy();
  expect(screen.getByText('Touchez le carburant de votre voiture')).toBeTruthy();
  expect(screen.getByText('Écrivez la valeur, par exemple 5 000 000')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('energie-ESSENCE'));
  expect(screen.getByText('1 réponse à corriger')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('valeur'), '6000000');
  expect(screen.getByTestId('valeur').props.value).toBe('6\u202f000\u202f000');
  expect(screen.queryByText(/à corriger/)).toBeNull();
  await fireEvent.press(screen.getByTestId('cv-plus'));
  expect(screen.getByTestId('cv')).toHaveTextContent('9');
  await fireEvent.press(screen.getByTestId('remorque-oui'));
  await fireEvent.press(screen.getByTestId('voir-prix'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/formules'));
  await screen.findByTestId('prix-CONFORT');
  expect(appels.find((a) => a.chemin === '/simulations/auto')?.corps).toMatchObject({
    vehicule: { energie: 'ESSENCE', puissanceFiscaleCv: 9, remorque: true, valeurNeuve: 6_000_000 },
  });
});
