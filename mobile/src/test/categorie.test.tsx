import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

it('propose les catégories 1 (particuliers) et 5 (moto), les autres plus tard', async () => {
  const r = await rendreApp(serveur(), '/simulation/categorie');
  expect(screen.getByLabelText(/^Transport \(privé\) de marchandises.*bientôt disponible/)).toBeTruthy();
  expect(screen.queryByLabelText('Moto (2, 3, 4 roues), bientôt disponible')).toBeNull();
  // Catégories disponibles en tête : voiture, puis moto, puis celles à venir.
  const titres = screen.getAllByText(/^(Particuliers \/|Moto \(|Transport \()/).map((n) => String(n.props.children));
  expect(titres.slice(0, 3)).toEqual(['Particuliers / Tourisme', 'Moto (2, 3, 4 roues)', 'Transport (privé) de marchandises']);
  await fireEvent.press(screen.getByLabelText(/^Moto \(2, 3, 4 roues\)/));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/carte-grise'));
  await fireEvent.press(await screen.findByTestId('saisir-main'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(await screen.findByText('Votre moto')).toBeTruthy();
});
