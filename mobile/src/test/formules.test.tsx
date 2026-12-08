import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { ajouterJours, aujourdhui, dateAbregee, dateFin } from '../simulation/offres';
import { BRANCHES, COMPAGNIES, fauxCalcul, fauxServeur, json, rendreApp, VOITURE } from './outils';

// Un fichier par écran, le test qui navigue en dernier (le routeur garde son état après une navigation).
const routes = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES), 'POST /simulations/auto': fauxCalcul };

describe('Formules', () => {
  it('affiche le prix de départ de chaque formule et recalcule quand la durée change', async () => {
    const { fetchFn, appels } = fauxServeur(routes);
    await rendreApp(fetchFn, '/simulation/formules', VOITURE);
    expect(await screen.findByTestId('prix-ESSENTIEL')).toHaveTextContent('12\u202f000 F');
    expect(screen.getByTestId('prix-CONFORT')).toHaveTextContent('36\u202f000 F');
    expect(screen.getByTestId('prix-SERENITE')).toHaveTextContent('60\u202f000 F');
    const simulations = () => appels.filter((a) => a.chemin === '/simulations/auto');
    expect(simulations()).toHaveLength(3);
    expect(simulations()[0].corps).toMatchObject({ dureeMois: 12, vehicule: { valeurNeuve: 8_000_000, valeurDeclaree: 6_000_000, nombrePlaces: 5 } });

    await fireEvent.press(screen.getByTestId('duree-3'));
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('3\u202f000 F'));
    expect(simulations()).toHaveLength(6);
    await fireEvent.press(screen.getByTestId('duree-12'));
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('12\u202f000 F'));
    expect(simulations()).toHaveLength(6); // déjà calculé : pas de nouvel appel
  });

  it('laisse choisir la date de début et la date de fin', async () => {
    const { fetchFn, appels } = fauxServeur(routes);
    await rendreApp(fetchFn, '/simulation/formules', VOITURE);
    await screen.findByTestId('prix-ESSENTIEL');
    await fireEvent.press(screen.getByTestId('changer-dates'));
    const debut = ajouterJours(aujourdhui(), 3);
    await fireEvent.press(screen.getByTestId(`debut-${debut}`));
    await fireEvent.press(screen.getByTestId('fin-5'));
    expect(screen.getByTestId('periode')).toHaveTextContent(`Du ${dateAbregee(debut)} au ${dateAbregee(dateFin(debut, 5))} ·`);
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('5\u202f000 F'));
    const derniere = appels.filter((a) => a.chemin === '/simulations/auto').at(-1);
    expect(derniere?.corps).toMatchObject({ dureeMois: 5, dateDebut: debut });
  });

  it('montre « Patientez un instant » quand la limite de simulations est atteinte', async () => {
    const { fetchFn } = fauxServeur({ ...routes, 'POST /simulations/auto': () => json({ code: 'TROP_DE_REQUETES', status: 429 }, 429, { 'Retry-After': '42' }) });
    await rendreApp(fetchFn, '/simulation/formules', VOITURE);
    expect(await screen.findByText('Patientez un instant')).toBeTruthy();
    expect(screen.getByText('0:42')).toBeTruthy();
  });

  it("envoie vers « Pas encore d'offre » quand la catégorie n'a pas de barème", async () => {
    const { fetchFn } = fauxServeur({ ...routes, 'POST /simulations/auto': () => json({ code: 'CATEGORIE_NON_SUPPORTEE', status: 422, title: 'x', type: 'x' }, 422) });
    const r = await rendreApp(fetchFn, '/simulation/formules', { ...VOITURE, categorie: 5 });
    await waitFor(() => expect(r.getPathname()).toBe('/simulation/aucune-offre'));
    expect(await screen.findByText("Pas encore d'offre pour ce véhicule")).toBeTruthy();
  });
});
