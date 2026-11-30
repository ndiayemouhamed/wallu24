import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

describe('Accueil', () => {
  it('affiche les 4 boutons et les assureurs partenaires', async () => {
    await rendreApp(serveur());
    for (const t of ['Mes simulations', 'Sinistres', 'Mes contrats', 'Mes objets']) expect(screen.getByText(t)).toBeTruthy();
    expect(await screen.findByLabelText('Logo AXA Sénégal')).toBeTruthy();
  });
  it('lance la simulation', async () => {
    const r = await rendreApp(serveur());
    await fireEvent.press(screen.getByTestId('simuler'));
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/branche'));
  });
});
