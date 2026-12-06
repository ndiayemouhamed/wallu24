import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

it('propose les catégories 1 (voiture) et 5 (moto), les autres plus tard', async () => {
  const r = await rendreApp(serveur(), '/simulation/categorie');
  expect(screen.getByLabelText(/^Transport \(privé\) de marchandises.*bientôt disponible/)).toBeTruthy();
  expect(screen.queryByLabelText('Moto (2, 3, 4 roues), bientôt disponible')).toBeNull();
  // Catégories disponibles en tête : voiture, puis moto, puis celles à venir.
  const titres = screen.getAllByText(/^(Automobile$|Moto \(|Transport \()/).map((n) => String(n.props.children));
  expect(titres.slice(0, 3)).toEqual(['Automobile', 'Moto (2, 3, 4 roues)', 'Transport (privé) de marchandises']);
  await fireEvent.press(screen.getByLabelText(/^Moto \(2, 3, 4 roues\)/));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/carte-grise'));
  await fireEvent.press(await screen.findByTestId('saisir-main'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(await screen.findByText('Votre moto')).toBeTruthy();
});

it('affiche les catégories réglées au back office (titre, sous-titre, catégorie désactivée retirée)', async () => {
  const fetchFn = fauxServeur({ ...routes, 'GET /simulations/auto/categories': () => json([
    { numero: 1, categorie: 'CAT1', titre: 'Auto', sousTitre: 'Perso ou pro', libelle: 'Véhicules particuliers et de Tourisme', disponible: true },
    { numero: 2, categorie: 'CAT2', titre: 'Camionnette', libelle: 'Transport privé', disponible: false },
  ]) }).fetchFn;
  await rendreApp(fetchFn, '/simulation/categorie');
  expect(await screen.findByText('Auto')).toBeTruthy();
  expect(screen.getByText('Perso ou pro')).toBeTruthy();
  expect(screen.getByLabelText(/^Camionnette.*bientôt disponible/)).toBeTruthy();
  expect(screen.queryByText(/^Moto \(/)).toBeNull();
});
