import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { ajouterJours, aujourdhui, dateCourte } from '../simulation/offres';
import { CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 14.69281, longitude: -17.44672 } })),
  reverseGeocodeAsync: jest.fn(async () => [{ name: 'Sahm', street: 'Rond-point Sahm', streetNumber: null, district: 'Médina', city: 'Dakar', subregion: null, region: null }]),
}));

const jour = aujourdhui();
const leContrat = contrat({ dateDebut: ajouterJours(jour, -20), dateFin: ajouterJours(jour, 345) });
const cree = (corps: Record<string, unknown>) => json({
  id: 'sin-9', numero: 'SIN-2026-000031', statut: 'ENVOYEE', photos: [], suivi: [], assure: { prenom: 'Karim', nom: 'Sy', telephone: '+221774120815' }, declareLe: new Date().toISOString(), temoins: [], zones: [], circonstances: null,
  conducteur: null, tiers: null,
  contrat: { id: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: { code: 'AXA', nom: 'AXA Sénégal' }, immatriculation: 'DK-482-BC' }, ...corps,
}, 201);

async function remplirEtape1() {
  expect(await screen.findByLabelText('Déjà rempli : vous, la voiture, le contrat W24-AUTO-2026-000413')).toBeTruthy();
  expect(screen.getByTestId('champ-date').props.value).toBe(dateCourte(jour));
  await fireEvent.press(screen.getByTestId('suivant'));
  expect(screen.getByText("Choisissez ce qui s'est passé")).toBeTruthy();
  expect(screen.getByText(/Heure au format HH:MM/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('type-ACCIDENT'));
  await fireEvent.changeText(screen.getByTestId('champ-heure'), '1830');
  expect(screen.getByTestId('champ-heure').props.value).toBe('18:30');
  await fireEvent.press(screen.getByTestId('ici'));
  await waitFor(() => expect(screen.getByTestId('champ-lieu').props.value).toBe('Rond-point Sahm, Médina, Dakar'));
  await fireEvent.press(screen.getByTestId('suivant'));
  expect(await screen.findByText('Étape 2 sur 3')).toBeTruthy();
}

it('renvoie à la date quand le serveur la refuse', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /contrats/contrat-1': () => json(leContrat),
    'POST /contrats/contrat-1/sinistres': () => json({
      type: 'about:blank', title: 'Données invalides', status: 400, code: 'VALIDATION_ECHOUEE', detail: 'Ce contrat ne couvrait pas cette date.',
      erreurs: [{ champ: 'date', message: 'hors de la période du contrat' }],
    }, 400),
  });
  await rendreApp(fetchFn, '/sinistres/declarer?contrat=contrat-1', undefined, 'r'.repeat(40));
  await remplirEtape1();
  await fireEvent.press(screen.getByTestId('autre-vehicule-false'));
  await fireEvent.press(screen.getByTestId('blesses-false'));
  await fireEvent.press(screen.getByTestId('constat-AUCUN'));
  await fireEvent.press(screen.getByTestId('suivant'));
  await fireEvent.press(await screen.findByTestId('suivant'));
  await fireEvent.press(await screen.findByTestId('confirmer'));
  await fireEvent.press(screen.getByTestId('envoyer'));
  expect(await screen.findByText('Ce contrat ne couvrait pas cette date.')).toBeTruthy();
  expect(screen.getByText('Étape 1 sur 3')).toBeTruthy();
});

it('déclare un accident en 3 étapes, vérifie, envoie', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /contrats/contrat-1': () => json(leContrat),
    'POST /contrats/contrat-1/sinistres': (r) => r.clone().json().then((c: Record<string, unknown>) => cree(c)),
  });
  const r = await rendreApp(fetchFn, '/sinistres/declarer?contrat=contrat-1', undefined, 'r'.repeat(40));
  await remplirEtape1();

  // Étape 2 : les réponses oui / non sont obligatoires.
  await fireEvent.press(screen.getByTestId('suivant'));
  expect(screen.getAllByText('Répondez oui ou non')).toHaveLength(2);
  await fireEvent.press(screen.getByTestId('autre-vehicule-true'));
  await fireEvent.changeText(screen.getByTestId('champ-tiers-immat'), 'dk-129-ab');
  await fireEvent.press(screen.getByTestId('blesses-false'));
  await fireEvent.press(screen.getByTestId('constat-AMIABLE'));
  await fireEvent.press(screen.getByTestId('ajouter-temoin'));
  await fireEvent.changeText(screen.getByTestId('champ-temoin-nom-0'), 'Awa Ndiaye');
  await fireEvent.press(screen.getByTestId('suivant'));

  // Étape 3 : endroits abîmés, rien d'obligatoire.
  expect(await screen.findByText('Étape 3 sur 3')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('zone-AVANT'));
  await fireEvent.press(screen.getByTestId('zone-DROITE'));
  await fireEvent.changeText(screen.getByTestId('champ-circonstances'), "Le taxi a freiné d'un coup.");
  await fireEvent.press(screen.getByTestId('suivant'));

  // Vérifier, puis envoyer après la confirmation.
  expect(await screen.findByText('Avant, côté droit')).toBeTruthy();
  expect(screen.getByText('DK-129-AB')).toBeTruthy();
  expect(screen.getByText('Awa Ndiaye')).toBeTruthy();
  expect(screen.getByTestId('envoyer')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('confirmer'));
  await fireEvent.press(screen.getByTestId('envoyer'));

  await waitFor(() => expect(r.getPathname()).toBe('/sinistres/envoye'));
  expect(await screen.findByTestId('numero-sinistre')).toHaveTextContent('SIN-2026-000031');
  expect(screen.getByText('AXA a reçu votre déclaration et va vous appeler.')).toBeTruthy();
  const post = appels.find((a) => a.methode === 'POST' && a.chemin.endsWith('/sinistres'));
  expect(post?.corps).toEqual({
    type: 'ACCIDENT', date: jour, heure: '18:30', lieu: 'Rond-point Sahm, Médina, Dakar', position: { latitude: 14.69281, longitude: -17.44672 }, conducteur: null,
    tiers: { immatriculation: 'DK-129-AB' }, blesses: false, constat: 'AMIABLE', temoins: [{ nom: 'Awa Ndiaye' }],
    zones: ['AVANT', 'DROITE'], circonstances: "Le taxi a freiné d'un coup.",
  });
});
