import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { ouvrirDocument } from '../souscription/outils';
import { CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

jest.mock('../souscription/outils', () => ({
  ...jest.requireActual('../souscription/outils'),
  ouvrirDocument: jest.fn(),
}));
const ouvrir = ouvrirDocument as jest.MockedFunction<typeof ouvrirDocument>;

it("télécharge la note d'opération depuis les documents du contrat", async () => {
  ouvrir.mockResolvedValueOnce(true);
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(contrat()) });
  await rendreApp(fetchFn, '/contrats/contrat-1', undefined, 'r'.repeat(40));
  const ligne = await screen.findByTestId('document-note-operation');
  expect(screen.getByText("Note d'opération")).toBeTruthy();
  await fireEvent.press(ligne);
  await waitFor(() => expect(ouvrir).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'contrat-1' }), 'note-operation', false));
  expect(screen.queryByText(/n'a pas pu être téléchargée/)).toBeNull();
});

it("signale l'échec du téléchargement de la note d'opération", async () => {
  ouvrir.mockResolvedValueOnce(false);
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(contrat()) });
  await rendreApp(fetchFn, '/contrats/contrat-1', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('document-note-operation'));
  expect(await screen.findByText("La note d'opération n'a pas pu être téléchargée. Vérifiez votre connexion et réessayez.")).toBeTruthy();
});

it("pas de note d'opération tant que le contrat n'est pas payé", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(contrat({ statut: 'EN_ATTENTE_PAIEMENT', attestationDisponible: false, paiement: null })) });
  await rendreApp(fetchFn, '/contrats/contrat-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText("L'attestation sera disponible quand le contrat sera payé.")).toBeTruthy();
  expect(screen.queryByTestId('document-note-operation')).toBeNull();
});
