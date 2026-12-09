import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { ajouterJours, aujourdhui, dateAbregee, dateFin, finDuree } from '../simulation/offres';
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

  it('laisse choisir le début et une fin au jour près, au prorata des jours', async () => {
    const { fetchFn, appels } = fauxServeur(routes);
    await rendreApp(fetchFn, '/simulation/formules', VOITURE);
    await screen.findByTestId('prix-ESSENTIEL');
    await fireEvent.press(screen.getByTestId('changer-dates'));

    // Début : le calendrier s'ouvre sur la fin ; on passe au début.
    await fireEvent.press(screen.getByTestId('champ-debut'));
    const debut = ajouterJours(aujourdhui(), 3);
    if (debut.slice(0, 7) !== aujourdhui().slice(0, 7)) await fireEvent.press(screen.getByTestId('calendrier-debut-apres'));
    await fireEvent.press(screen.getByTestId(`calendrier-debut-${debut}`));

    // Fin : le calendrier s'ouvre sur la fin actuelle (12 mois) ; on recule jusqu'à 3 mois et 10 jours.
    const fin = finDuree(debut, 3, 10);
    const actuelle = dateFin(debut, 12);
    const ecart = (Number(actuelle.slice(0, 4)) - Number(fin.slice(0, 4))) * 12 + Number(actuelle.slice(5, 7)) - Number(fin.slice(5, 7));
    for (let i = 0; i < ecart; i++) await fireEvent.press(screen.getByTestId('calendrier-fin-avant'));
    await fireEvent.press(screen.getByTestId(`calendrier-fin-${fin}`));

    expect(screen.getByTestId('periode')).toHaveTextContent(`Du ${dateAbregee(debut)} au ${dateAbregee(fin)} ·`);
    expect(screen.getByTestId('duree')).toHaveTextContent('Durée : 3 mois et 10 jours · prix au prorata des jours');
    expect(screen.getByTestId('duree-3')).not.toBeChecked();
    // 1 000 F × (3 + 10 × 12 / 365) = 3 329 F
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('3\u202f329 F'));
    const derniere = appels.filter((a) => a.chemin === '/simulations/auto').at(-1);
    expect(derniere?.corps).toMatchObject({ dateDebut: debut, dateFin: fin });

    // Une durée en mois efface la fin au jour près.
    await fireEvent.press(screen.getByTestId('duree-6'));
    expect(screen.getByTestId('periode')).toHaveTextContent(`Du ${dateAbregee(debut)} au ${dateAbregee(dateFin(debut, 6))} ·`);
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('6\u202f000 F'));
    expect(appels.filter((a) => a.chemin === '/simulations/auto').at(-1)?.corps).not.toHaveProperty('dateFin');
  });

  it("permet une garantie d'un seul jour", async () => {
    const { fetchFn, appels } = fauxServeur(routes);
    await rendreApp(fetchFn, '/simulation/formules', VOITURE);
    await screen.findByTestId('prix-ESSENTIEL');
    await fireEvent.press(screen.getByTestId('changer-dates'));
    const debut = ajouterJours(aujourdhui(), 1);
    for (let i = 0; i < 12; i++) await fireEvent.press(screen.getByTestId('calendrier-fin-avant'));
    await fireEvent.press(screen.getByTestId(`calendrier-fin-${debut}`));
    expect(screen.getByTestId('duree')).toHaveTextContent('Durée : 1 jour · prix au prorata des jours');
    // 1 000 F × 12 / 365 = 33 F
    await waitFor(() => expect(screen.getByTestId('prix-ESSENTIEL')).toHaveTextContent('33 F'));
    expect(appels.filter((a) => a.chemin === '/simulations/auto').at(-1)?.corps).toMatchObject({ dateDebut: debut, dateFin: debut });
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
