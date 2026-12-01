import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

const page = (contenu: unknown[]) => ({ page: 0, taille: 100, totalElements: contenu.length, totalPages: 1, contenu });

it("montre l'attestation avec son QR code", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(contrat()) });
  await rendreApp(fetchFn, '/contrats/contrat-1/attestation?nouveau=1', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('numero-attestation')).toHaveTextContent("N° W24-AUTO-2026-000413 · à présenter lors d'un contrôle");
  expect(screen.getByText('Vous êtes assuré')).toBeTruthy();
  expect(screen.getByText('Paiement Wave reçu · 77\u202f589 F')).toBeTruthy();
  expect(screen.getByText('Active')).toBeTruthy();
  expect(screen.getByText('01/12/2026 → 30/11/2027')).toBeTruthy();
  expect(screen.getByLabelText("QR code de vérification de l'attestation")).toBeTruthy();
  expect(screen.getByTestId('telecharger')).toBeTruthy();
});

it('détaille le contrat : protections, documents, historique', async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(contrat()) });
  await rendreApp(fetchFn, '/contrats/contrat-1', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('numero-contrat')).toHaveTextContent('W24-AUTO-2026-000413');
  expect(screen.getByText('AXA Sur mesure')).toBeTruthy();
  expect(screen.getByText('Vous êtes protégé contre')).toBeTruthy();
  expect(screen.getByText('61\u202f294 F')).toBeTruthy();
  expect(screen.getByText('Payé par Wave')).toBeTruthy();
  expect(screen.getByText('30/11/2026 · 77\u202f589 F')).toBeTruthy();
  expect(screen.getByTestId('document-attestation')).toBeTruthy();
});

it('range les contrats en cours et terminés, sans les paiements abandonnés, puis ouvre un contrat', async () => {
  const contenu = [
    contrat(),
    contrat({ id: 'contrat-2', numero: 'W24-AUTO-2025-000100', statut: 'EXPIRE', dateDebut: '2025-01-01', dateFin: '2025-12-31' }),
    contrat({ id: 'contrat-3', numero: 'W24-AUTO-2026-000500', statut: 'EN_ATTENTE_PAIEMENT', attestationDisponible: false }),
  ];
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats': () => json(page(contenu)), 'GET /contrats/contrat-1': () => json(contrat()) });
  const r = await rendreApp(fetchFn, '/contrats', undefined, 'r'.repeat(40));
  expect(await screen.findByText('En cours · 1')).toBeTruthy();
  expect(screen.getByText('Terminés · 1')).toBeTruthy();
  expect(screen.queryByTestId('contrat-W24-AUTO-2026-000500')).toBeNull();
  await fireEvent.press(screen.getByText('Terminés · 1'));
  expect(await screen.findByTestId('contrat-W24-AUTO-2025-000100')).toBeTruthy();
  await fireEvent.press(screen.getByText('En cours · 1'));
  expect(await screen.findByTestId('contrat-W24-AUTO-2026-000413')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('attestation-W24-AUTO-2026-000413'));
  await waitFor(() => expect(r.getPathname()).toBe('/contrats/contrat-1/attestation'));
});

it("montre un contrat annulé : motif, attestation retirée (BO-T8)", async () => {
  const annule = { ...contrat(), statut: 'ANNULE', attestationDisponible: false, annulation: { le: '2026-12-01T11:00:00Z', motif: 'Doublon' } };
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats/contrat-1': () => json(annule) });
  await rendreApp(fetchFn, '/contrats/contrat-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText(/Contrat annulé le 01\/12\/2026 : Doublon/)).toBeTruthy();
  expect(screen.getByText("Le contrat est annulé : l'attestation n'est plus valable.")).toBeTruthy();
  expect(screen.queryByTestId('document-attestation')).toBeNull();
});

it('ramène à la connexion quand le back office a fermé la session (BO-T9)', async () => {
  let rotations = 0;
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'POST /auth/refresh': () => (++rotations === 1 ? CONNECTE['POST /auth/refresh']() : json({ code: 'REFRESH_TOKEN_INVALIDE', status: 401, title: 'x', type: 'x' }, 401)),
    // Le refus arrive après l'ouverture de la session : il déclenche une nouvelle rotation, refusée.
    'GET /contrats': (async () => {
      await new Promise((f) => setTimeout(f, 30));
      return json({ code: 'NON_AUTHENTIFIE', status: 401, title: 'x', type: 'x' }, 401);
    }),
  });
  const r = await rendreApp(fetchFn, '/contrats', undefined, 'r'.repeat(40));
  await waitFor(() => expect(r.getPathname()).toBe('/compte/connexion'));
  expect(await screen.findByText(/Votre session a été fermée/)).toBeTruthy();
});
