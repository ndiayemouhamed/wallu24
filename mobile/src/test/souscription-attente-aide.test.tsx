import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, devis, fauxServeur, json, paiement, rendreApp } from './outils';

const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

it('au début de l’attente, pas d’aide : le client valide', async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /paiements/paie-1': () => json(paiement()) });
  await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Validez dans Wave')).toBeTruthy();
  expect(screen.queryByTestId('aide-paiement')).toBeNull();
});

it('carte bancaire : après 2 minutes, propose de rouvrir la page de paiement', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /paiements/paie-1': () => json(paiement({ moyen: 'CARTE', telephonePaiement: null, urlPaiement: 'https://paiement.test/p/1', creeLe: ilYA(3) })),
  });
  await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText("La page de paiement ne s'est pas ouverte ?")).toBeTruthy();
  expect(screen.getByTestId('rouvrir-page')).toBeTruthy();
});

it('après 2 minutes, « Écrire au service client » ouvre WhatsApp avec le paiement en cours', async () => {
  const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'GET /paiements/paie-1': () => json(paiement({ creeLe: ilYA(3) })),
    'GET /assistance': () => json({ whatsapp: '+221771234567' }),
  });
  await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('aide-service-client'));
  await waitFor(() => expect(ouvrir).toHaveBeenCalled());
  const lien = ouvrir.mock.calls[0][0];
  expect(lien.startsWith('https://wa.me/221771234567?text=')).toBe(true);
  expect(decodeURIComponent(lien.split('text=')[1])).toMatch(/^Bonjour Walloo24, mon paiement Wave de .+ F n'aboutit pas \(réf\. paie-1\)\.$/);
  ouvrir.mockRestore();
});

it('mobile money : après 2 minutes, « Renvoyer la demande » rouvre le paiement avec le même moyen', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'GET /paiements/paie-1': () => json(paiement({ creeLe: ilYA(3) })),
    'GET /souscriptions/devis/devis-1': () => json(devis({ piecesDeposees: devis().piecesRequises })),
    'GET /moyens-paiement': () => json(['WAVE', 'ORANGE_MONEY']),
  });
  const r = await rendreApp(fetchFn, '/souscription/attente/paie-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Pas reçu la demande ?')).toBeTruthy();
  expect(screen.getByText('Ouvrez Wave : la demande vous y attend. Rien reçu ? Renvoyez-la.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('renvoyer-demande'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/paiement/devis-1'));
  expect(await screen.findByTestId('moyen-WAVE')).toHaveProp('accessibilityState', expect.objectContaining({ checked: true }));
});
