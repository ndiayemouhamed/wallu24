import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

it("signale les réponses manquantes, puis passe à l'étape 2 avec les réponses gardées", async () => {
  const r = await rendreApp(serveur(), '/simulation/vehicule');
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('2 réponses à corriger')).toBeTruthy();
  expect(screen.getByText('Touchez le carburant de votre voiture')).toBeTruthy();
  expect(screen.getByText('Écrivez la valeur, par exemple 5 000 000')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('energie-ESSENCE'));
  expect(screen.getByText('1 réponse à corriger')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('valeur'), '6000000');
  expect(screen.getByTestId('valeur').props.value).toBe('6 000 000');
  expect(screen.queryByText(/à corriger/)).toBeNull();
  await fireEvent.press(screen.getByTestId('cv-plus'));
  expect(screen.getByTestId('cv')).toHaveTextContent('9');
  await fireEvent.press(screen.getByTestId('remorque-oui'));
  await fireEvent.press(screen.getByTestId('voir-prix'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/formules'));
  expect(await screen.findByTestId('resume')).toHaveTextContent('Essence · 9 CV · 6 000 000 F · avec remorque');
});
