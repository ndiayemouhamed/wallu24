import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, devis, fauxServeur, json, rendreApp } from './outils';

const LISTE = [
  devis({ id: 'd-valide' }),
  devis({ id: 'd-vieux', statut: 'EXPIRE', valideJusquA: '2026-11-28T10:00:00Z', creeLe: '2026-11-28T09:30:00Z', dateDebut: '2026-11-29' }),
  devis({ id: 'd-paye', statut: 'PAYE', contratId: 'contrat-1' }),
];

it('liste les devis avec leur état : prix garanti, à mettre à jour, payé', async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis': () => json(LISTE) });
  await rendreApp(fetchFn, '/simulations', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('etat-d-valide')).toHaveTextContent(/^Prix garanti encore 2[45] min$/);
  expect(screen.getByTestId('etat-d-vieux')).toHaveTextContent('Prix à mettre à jour');
  expect(screen.getByTestId('etat-d-paye')).toHaveTextContent('Payé · contrat actif');
  expect(screen.getAllByText('Auto · AXA Sur mesure').length).toBe(3);
  expect(screen.getByText('DK-482-BC · 28/11/2026')).toBeTruthy();
});

it('retire un devis non payé de la liste', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis': () => json(LISTE), 'DELETE /souscriptions/devis/d-vieux': () => new Response(null, { status: 204 }),
  });
  await rendreApp(fetchFn, '/simulations', undefined, 'r'.repeat(40));
  expect(screen.queryByTestId('supprimer-d-paye')).toBeNull();
  await fireEvent.press(await screen.findByTestId('supprimer-d-vieux'));
  await waitFor(() => expect(screen.queryByTestId('devis-d-vieux')).toBeNull());
  expect(appels.some((a) => a.methode === 'DELETE' && a.chemin === '/souscriptions/devis/d-vieux')).toBe(true);
  await fireEvent.changeText(screen.getByTestId('recherche'), 'tH-12');
  expect(screen.queryByTestId('devis-d-valide')).toBeNull();
});

it('recalcule le prix d’un vieux devis et ouvre le nouveau', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis': () => json(LISTE),
    'POST /souscriptions/devis': () => json(devis({ id: 'd-neuf' }), 201), 'GET /souscriptions/devis/d-neuf': () => json(devis({ id: 'd-neuf' })),
  });
  const r = await rendreApp(fetchFn, '/simulations', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('nouveau-prix-d-vieux'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/devis/d-neuf'));
  expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/souscriptions/devis')?.corps).toMatchObject({ compagnie: 'AXA', garanties: ['RC', 'VOL'] });
});


it('compte et filtre les devis auto et moto', async () => {
  const liste = [...LISTE, devis({ id: 'd-moto', vehicule: { ...LISTE[0].vehicule, categorie: 5 } })];
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /souscriptions/devis': () => json(liste) });
  await rendreApp(fetchFn, '/simulations', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Tous · 4')).toBeTruthy();
  expect(screen.getByText('Auto · 3')).toBeTruthy();
  expect(screen.getByText('Moto · 1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('filtre-moto'));
  expect(screen.getByTestId('devis-d-moto')).toBeTruthy();
  expect(screen.queryByTestId('devis-d-valide')).toBeNull();
  await fireEvent.press(screen.getByTestId('filtre-auto'));
  expect(screen.queryByTestId('devis-d-moto')).toBeNull();
  expect(screen.getByTestId('devis-d-valide')).toBeTruthy();
});
