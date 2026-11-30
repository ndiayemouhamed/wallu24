import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

it('ne propose que la catégorie 1 (particuliers)', async () => {
  const r = await rendreApp(serveur(), '/simulation/categorie');
  expect(screen.getByLabelText('Moto (2, 3, 4 roues), bientôt disponible')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(/^Particuliers \/ Tourisme/));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
});
