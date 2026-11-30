import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

describe('Branche', () => {
  it("n'active pas une branche que l'API ne propose pas", async () => {
    await rendreApp(fauxServeur({ ...routes, 'GET /branches': () => json([]) }).fetchFn, '/simulation/branche');
    expect(await screen.findByLabelText('Auto / Moto, bientôt disponible')).toBeTruthy();
  });
  it('montre « Pas de connexion internet » puis réessaie', async () => {
    let enLigne = false;
    const { fetchFn } = fauxServeur({ ...routes, 'GET /branches': () => { if (!enLigne) throw new TypeError('Network request failed'); return json(BRANCHES); } });
    await rendreApp(fetchFn, '/simulation/branche');
    expect(await screen.findByText('Pas de connexion internet')).toBeTruthy();
    enLigne = true;
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByLabelText(/^Auto \/ Moto/)).toBeTruthy();
  });
  it('active Auto / Moto et garde les autres branches pour plus tard', async () => {
    const r = await rendreApp(serveur(), '/simulation/branche');
    await fireEvent.press(await screen.findByLabelText(/^Auto \/ Moto/));
    expect(screen.getByLabelText('Santé, bientôt disponible')).toBeTruthy();
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/categorie'));
  });
});
