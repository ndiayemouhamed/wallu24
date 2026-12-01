import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, contrat, fauxServeur, json, paiement, rendreApp } from './outils';

it('explique un paiement refusé et propose de payer à nouveau', async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /paiements/paie-1': () => json(paiement({ statut: 'ECHOUE' })) });
  await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Paiement refusé')).toBeTruthy();
  expect(screen.getByTestId('payer-autrement')).toBeTruthy();
});

it('en démonstration, « Paiement accepté » mène au contrat', async () => {
  let confirme = false;
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE,
    'GET /paiements/paie-1': () => json(confirme ? paiement({ statut: 'CONFIRME', contratId: 'contrat-1', confirmeLe: new Date().toISOString() }) : paiement()),
    'POST /simulateur/paiements/paie-1/accepter': () => { confirme = true; return new Response(null, { status: 204 }); },
    'GET /contrats/contrat-1': () => json(contrat()),
  });
  const r = await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Validez dans Wave')).toBeTruthy();
  expect(screen.getByText('77 589 F · 77 412 08 15')).toBeTruthy();
  expect(screen.getByTestId('compte-a-rebours')).toHaveTextContent(/^1[45]:\d\d$/);
  await fireEvent.press(screen.getByTestId('simuler-accepter'));
  await waitFor(() => expect(r.getPathname()).toBe('/contrats/contrat-1/attestation'));
  expect(appels.some((a) => a.chemin === '/simulateur/paiements/paie-1/accepter')).toBe(true);
  expect(await screen.findByText('Vous êtes assuré')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('retour-accueil'));
  await waitFor(() => expect(r.getPathname()).toBe('/'));
});
