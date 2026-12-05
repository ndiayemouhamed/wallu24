import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };
const serveur = () => fauxServeur(routes).fetchFn;

describe('Accueil sans compte', () => {
  it('met la simulation en avant et cache les boutons réservés aux clients', async () => {
    await rendreApp(serveur());
    expect(await screen.findByText('Que voulez-vous assurer ?')).toBeTruthy();
    expect(screen.getByText('Se connecter')).toBeTruthy();
    expect(screen.getByText('Gratuit, sans créer de compte')).toBeTruthy();
    for (const t of ['Mes simulations', 'Mes contrats', 'Mes objets', 'Sinistres']) expect(screen.queryByText(t)).toBeNull();
    expect(await screen.findByLabelText('Logo AXA Sénégal')).toBeTruthy();
  });
  it('« Voir les prix » ouvre la photo de la carte grise, puis la fiche de la voiture', async () => {
    const r = await rendreApp(serveur());
    await screen.findByLabelText('Logo AXA Sénégal'); // les branches arrivent en même temps
    await fireEvent.press(screen.getByTestId('accueil-voir-prix'));
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/carte-grise'));
    await fireEvent.press(await screen.findByTestId('saisir-main'));
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  });
});
