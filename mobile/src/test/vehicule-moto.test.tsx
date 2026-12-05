import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { REPONSES_VIDES } from '../simulation/regles';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp } from './outils';

// Un fichier par écran : le routeur garde son état d'un test à l'autre.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };
const MOTO = { ...REPONSES_VIDES, brancheId: 1, categorie: 5 };

it('moto : cylindrée et année obligatoires, puis formules moto avec engin et cylindrée envoyés', async () => {
  const { fetchFn, appels } = fauxServeur(routes);
  const r = await rendreApp(fetchFn, '/simulation/vehicule', MOTO);
  expect(screen.getByText('Votre moto')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('2 réponses à corriger')).toBeTruthy();
  expect(screen.getByText('Écrivez la cylindrée, par exemple 125')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('cylindree'), '9999');
  await fireEvent.changeText(screen.getByTestId('annee'), '2021');
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('Cylindrée entre 1 et 5000 cm³')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('cylindree-125'));
  expect(screen.getByTestId('cylindree').props.value).toBe('125');
  await fireEvent.press(screen.getByTestId('engin-TRIPORTEUR'));
  await fireEvent.press(screen.getByTestId('usage-PROFESSIONNEL'));
  await fireEvent.press(screen.getByTestId('voir-prix'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/formules'));
  expect(await screen.findByText('Étendu')).toBeTruthy();
  await screen.findByTestId('prix-SERENITE');

  const corps = appels.filter((a) => a.chemin === '/simulations/auto').map((a) => a.corps as { garanties: string[]; vehicule: object });
  expect(corps.map((c) => c.garanties)).toEqual(expect.arrayContaining([['RC'], ['RC', 'PJ'], ['RC', 'PJ', 'IA']]));
  expect(corps[0].vehicule).toMatchObject({ categorie: 5, cylindreeCm3: 125, engin: 'TRIPORTEUR', usage: 'PROFESSIONNEL', valeurDeclaree: 0 });
});
