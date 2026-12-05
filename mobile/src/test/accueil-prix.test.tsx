import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

const PRIX = { categorie: 1, dureeMois: 12, devise: 'XOF', prix: [{ puissanceFiscaleCv: 2, montant: 31250 }, { puissanceFiscaleCv: 5, montant: 41250 }, { puissanceFiscaleCv: 8, montant: 52800 }] };

it('affiche le prix « à partir de » de la puissance choisie, puis ouvre la fiche avec cette puissance', async () => {
  const { fetchFn, appels } = fauxServeur({
    'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'GET /simulations/auto/prix-minimum': () => json(PRIX),
  });
  const r = await rendreApp(fetchFn);
  // 5–7 CV est choisi par défaut (maquette V4).
  expect(await screen.findByTestId('a-partir-de')).toHaveTextContent(/À partir de 41\s250\sF par an/);
  expect(appels.find((a) => a.chemin === '/simulations/auto/prix-minimum')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('puissance-2'));
  expect(screen.getByTestId('a-partir-de')).toHaveTextContent(/31\s250\sF/);
  await screen.findByLabelText('Logo AXA Sénégal'); // les branches arrivent en même temps
  await fireEvent.press(screen.getByTestId('accueil-voir-prix'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(await screen.findByTestId('cv')).toHaveTextContent('3');
});

it('sans prix (serveur injoignable), le mini-simulateur reste utilisable', async () => {
  const { fetchFn } = fauxServeur({ 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) });
  await rendreApp(fetchFn);
  expect(await screen.findByTestId('puissance-5')).toBeTruthy();
  await screen.findByLabelText('Logo AXA Sénégal');
  expect(screen.queryByTestId('a-partir-de')).toBeNull();
});
