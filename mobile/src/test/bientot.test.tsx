import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

it('annonce les parties à venir', async () => {
  await rendreApp(serveur());
  await fireEvent.press(screen.getByText('Mes contrats'));
  expect(await screen.findByText(/prochaine version/)).toBeTruthy();
});
