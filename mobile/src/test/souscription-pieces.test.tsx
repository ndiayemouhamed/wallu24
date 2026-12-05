import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import { CONNECTE, devis, fauxServeur, json, rendreApp } from './outils';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'data:image/jpeg;base64,/9j/4AAQ', mimeType: 'image/jpeg' }] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'data:image/jpeg;base64,/9j/4AAQ', mimeType: 'image/jpeg' }] })),
}));

// Sur téléphone, un menu propose l'appareil photo ou la galerie : on choisit l'appareil photo.
beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, boutons) => { boutons?.[0]?.onPress?.(); });
});

const TYPES = ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO', 'PIECE_IDENTITE_RECTO', 'PIECE_IDENTITE_VERSO'];
const ok = () => new Response(null, { status: 204 });

it('explique une photo trop lourde', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis()),
    'PUT /souscriptions/devis/devis-1/pieces/CARTE_GRISE_RECTO': () => json({ code: 'FICHIER_TROP_VOLUMINEUX', status: 413, title: 'x', type: 'x' }, 413),
  });
  await rendreApp(fetchFn, '/souscription/pieces/devis-1', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('photo-CARTE_GRISE_RECTO'));
  expect(await screen.findByText('Photo trop lourde (5 Mo au plus) : reprenez-la.')).toBeTruthy();
});

it('envoie les 4 photos puis passe au paiement', async () => {
  const routes = Object.fromEntries(TYPES.map((t) => [`PUT /souscriptions/devis/devis-1/pieces/${t}`, ok]));
  const { fetchFn, appels } = fauxServeur({ ...CONNECTE, ...routes, 'GET /souscriptions/devis/devis-1': () => json(devis({ piecesDeposees: ['CARTE_GRISE_RECTO'] })) });
  const r = await rendreApp(fetchFn, '/souscription/pieces/devis-1', undefined, 'r'.repeat(40));
  await screen.findByTestId('photo-CARTE_GRISE_VERSO');
  expect(screen.getByTestId('continuer')).toBeDisabled();
  for (const t of TYPES.slice(1)) {
    await fireEvent.press(screen.getByTestId(`photo-${t}`));
    await waitFor(() => expect(appels.some((a) => a.chemin.endsWith(`/pieces/${t}`))).toBe(true));
  }
  const envoi = appels.find((a) => a.chemin.endsWith('/pieces/PIECE_IDENTITE_VERSO'));
  expect(envoi?.methode).toBe('PUT');
  expect(envoi?.entetes.get('Content-Type')).toBe('image/jpeg');
  expect(envoi?.entetes.get('Authorization')).toBe('Bearer acces');
  await waitFor(() => expect(screen.getByTestId('continuer')).not.toBeDisabled());
  await fireEvent.press(screen.getByTestId('continuer'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/paiement/devis-1'));
});

it("ne demande que les pièces exigées pour le produit (BO-T6)", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis({
    piecesRequises: ['CARTE_GRISE_RECTO', 'PIECE_IDENTITE_RECTO'], piecesDeposees: ['CARTE_GRISE_RECTO', 'PIECE_IDENTITE_RECTO'] })) });
  await rendreApp(fetchFn, '/souscription/pieces/devis-1', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('photo-CARTE_GRISE_RECTO')).toBeTruthy();
  expect(screen.queryByTestId('photo-CARTE_GRISE_VERSO')).toBeNull();
  expect(screen.queryByTestId('photo-PIECE_IDENTITE_VERSO')).toBeNull();
  expect(screen.getByText('Carte grise (devant), Pièce d\'identité (devant)')).toBeTruthy();
  expect(screen.getByTestId('continuer')).not.toBeDisabled();
});

it("pièce d'identité facultative quand le produit n'exige que la carte grise", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis({
    piecesRequises: ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO'], piecesDeposees: ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO'] })) });
  await rendreApp(fetchFn, '/souscription/pieces/devis-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('FACULTATIF')).toBeTruthy();
  expect(screen.getByTestId('photo-PIECE_IDENTITE_RECTO')).toBeTruthy();
  expect(screen.getByTestId('photo-PIECE_IDENTITE_VERSO')).toBeTruthy();
  expect(screen.getByTestId('continuer')).not.toBeDisabled();
});
