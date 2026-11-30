import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, devis, fauxServeur, json, rendreApp } from './outils';

const SESSION = 'r'.repeat(40);

it('propose de recalculer un devis expiré', async () => {
  const expire = devis({ statut: 'EXPIRE', valideJusquA: '2026-11-01T10:00:00Z', dateDebut: '2026-11-02' });
  const { fetchFn, appels } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(expire), 'POST /souscriptions/devis': () => json(devis({ id: 'devis-2' }), 201) });
  await rendreApp(fetchFn, '/souscription/devis/devis-1', undefined, SESSION);
  expect(await screen.findByTestId('devis-expire')).toBeTruthy();
  expect(screen.queryByTestId('payer')).toBeNull();
  await fireEvent.press(screen.getByTestId('recalculer'));
  await waitFor(() => expect(appels.some((a) => a.methode === 'POST' && a.chemin === '/souscriptions/devis')).toBe(true));
  const corps = appels.find((a) => a.methode === 'POST' && a.chemin === '/souscriptions/devis')?.corps as { garanties: string[]; compagnie: string; dateDebut: string };
  expect(corps.garanties).toEqual(['RC', 'VOL']);
  expect(corps.compagnie).toBe('AXA');
  expect(corps.dateDebut > '2026-11-02').toBe(true);
});

it('détaille le prix puis envoie vers les pièces quand elles manquent', async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis()) });
  const r = await rendreApp(fetchFn, '/souscription/devis/devis-1', undefined, SESSION);
  expect(await screen.findByTestId('total-a-payer')).toHaveTextContent('77 589 F');
  expect(screen.getByText('Responsabilité civile')).toBeTruthy();
  expect(screen.getByText('3 695 F')).toBeTruthy();
  expect(screen.getByText('DK-4821-BC · essence 8 CV')).toBeTruthy();
  expect(screen.getByTestId('validite')).toHaveTextContent(/^2[45]:\d\d$/);
  await fireEvent.press(screen.getByTestId('payer'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/pieces/devis-1'));
});
