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
  expect(screen.getAllByText('Auto · AXA Sénégal Sur mesure').length).toBe(3);
  expect(screen.getByText('DK-4821-BC · 28/11/2026')).toBeTruthy();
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
