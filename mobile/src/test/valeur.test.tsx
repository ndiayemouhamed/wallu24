import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { REPONSES_VIDES } from '../simulation/regles';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp } from './outils';

const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

it('Essentiel (RC seule) : les offres directement, sans la valeur', async () => {
  const { fetchFn } = fauxServeur(routes);
  const r = await rendreApp(fetchFn, '/simulation/formules', { ...REPONSES_VIDES, brancheId: 1, categorie: 1, annee: '2019', carburant: 'ESSENCE', cv: 7 });
  await fireEvent.press(await screen.findByTestId('formule-ESSENTIEL'));
  await screen.findByTestId('prix-ESSENTIEL');
  await fireEvent.press(screen.getByTestId('comparer'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/offres'));
});
