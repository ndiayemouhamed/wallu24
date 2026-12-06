import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp } from './outils';

// Le routeur garde son état d'un test à l'autre dans un même fichier une fois qu'on a navigué :
// un fichier par écran, et le test qui navigue en dernier.
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

it("signale les réponses manquantes, gère l'hybride, puis passe à l'étape 2 avec les réponses gardées", async () => {
  const { fetchFn, appels } = fauxServeur(routes);
  const r = await rendreApp(fetchFn, '/simulation/vehicule');
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('2 réponses à corriger')).toBeTruthy();
  // La valeur n'est plus demandée à l'étape 1 (seulement si la formule en a besoin).
  expect(screen.queryByTestId('valeur-neuve')).toBeNull();
  expect(screen.getByText('Touchez le carburant de votre voiture')).toBeTruthy();
  expect(screen.getByText("Écrivez l'année, par exemple 2018")).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('immatriculation'), 'dk-123-ab');
  expect(screen.getByTestId('immatriculation').props.value).toBe('DK 123 AB');
  await fireEvent.changeText(screen.getByTestId('annee'), '2019');
  await fireEvent.press(screen.getByTestId('places-plus'));
  expect(screen.getByTestId('places')).toHaveTextContent('6');

  await fireEvent.press(screen.getByTestId('carburant-HYBRIDE'));
  expect(screen.queryByText(/à corriger/)).toBeNull();
  await fireEvent.press(screen.getByTestId('voir-prix'));
  expect(screen.getByText('1 réponse à corriger')).toBeTruthy();
  expect(screen.getByText('Touchez le moteur : essence ou gazole')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('moteur-ESSENCE'));

  await fireEvent.press(screen.getByTestId('cv-plus'));
  expect(screen.getByTestId('cv')).toHaveTextContent('9');
  await fireEvent.press(screen.getByTestId('remorque-oui'));
  await fireEvent.press(screen.getByTestId('usage-PROFESSIONNEL'));
  await fireEvent.press(screen.getByTestId('voir-prix'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/formules'));
  await screen.findByTestId('prix-CONFORT');
  expect(appels.find((a) => a.chemin === '/simulations/auto')?.corps).toMatchObject({
    vehicule: { energie: 'HYBRIDE_ESSENCE', puissanceFiscaleCv: 9, remorque: true, nombrePlaces: 6, valeurNeuve: 0, valeurDeclaree: 0, usage: 'PROFESSIONNEL' },
  });
  expect(screen.getAllByText('Prix exact après la valeur de la voiture')).toHaveLength(2); // Confort et Sérénité

  // Confort (vol) : la valeur est demandée avant les offres.
  await fireEvent.press(screen.getByTestId('comparer'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/valeur'));
  await fireEvent.press(screen.getByTestId('voir-offres'));
  expect(screen.getByText('Écrivez la valeur, par exemple 8 000 000')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('valeur-neuve'), '9000000');
  await fireEvent.changeText(screen.getByTestId('valeur-declaree'), '6000000');
  expect(screen.getByTestId('valeur-declaree').props.value).toBe('6\u202f000\u202f000');
  await fireEvent.press(screen.getByTestId('voir-offres'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/offres'));
  await waitFor(() => expect(appels.filter((a) => a.chemin === '/simulations/auto').at(-1)?.corps).toMatchObject({
    vehicule: { valeurNeuve: 9_000_000, valeurDeclaree: 6_000_000 },
  }));
});

