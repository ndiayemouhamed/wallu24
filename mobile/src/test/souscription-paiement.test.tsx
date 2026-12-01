import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, devis, fauxServeur, json, paiement, rendreApp } from './outils';

const pieces = { piecesDeposees: ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO', 'PIECE_IDENTITE_RECTO', 'PIECE_IDENTITE_VERSO'] };

it('explique un véhicule déjà assuré et change de clé au nouvel essai', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis(pieces)),
    'POST /souscriptions/devis/devis-1/paiements': () => json({ code: 'VEHICULE_DEJA_ASSURE', status: 409, title: 'x', type: 'x' }, 409),
  });
  await rendreApp(fetchFn, '/souscription/paiement/devis-1', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('moyen-CARTE'));
  await fireEvent.press(screen.getByTestId('confirmer-paiement'));
  expect(await screen.findByText('Ce véhicule est déjà assuré sur cette période.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('confirmer-paiement'));
  await waitFor(() => expect(appels.filter((a) => a.methode === 'POST' && a.chemin.endsWith('/paiements'))).toHaveLength(2));
  const cles = appels.filter((a) => a.chemin.endsWith('/paiements')).map((a) => a.entetes.get('Idempotency-Key'));
  expect(cles[0]).toMatch(/^.{8,64}$/);
  expect(cles[0]).not.toBe(cles[1]);
});

it('paie avec Wave depuis le numéro du compte puis attend la confirmation', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis(pieces)),
    'POST /souscriptions/devis/devis-1/paiements': () => json(paiement(), 201), 'GET /paiements/paie-1': () => json(paiement()),
  });
  const r = await rendreApp(fetchFn, '/souscription/paiement/devis-1', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('montant')).toHaveTextContent('77 589 F');
  expect(screen.getByTestId('confirmer-paiement')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('moyen-WAVE'));
  expect(screen.getByTestId('numero-paiement').props.value).toBe('77 412 08 15');
  await fireEvent.press(screen.getByTestId('confirmer-paiement'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/attente/paie-1'));
  expect(appels.find((a) => a.chemin.endsWith('/paiements'))?.corps).toEqual({ moyen: 'WAVE', telephonePaiement: '+221774120815' });
});

it('ne propose que les moyens autorisés dans le back office (BO-T6)', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis(pieces)), 'GET /moyens-paiement': () => json(['WAVE', 'ORANGE_MONEY']),
  });
  await rendreApp(fetchFn, '/souscription/paiement/devis-1', undefined, 'r'.repeat(40));
  expect(await screen.findByTestId('moyen-WAVE')).toBeTruthy();
  expect(screen.getByTestId('moyen-ORANGE_MONEY')).toBeTruthy();
  expect(screen.queryByTestId('moyen-CARTE')).toBeNull();
  expect(screen.queryByTestId('moyen-FREE_MONEY')).toBeNull();
});

it('explique un moyen retiré entre-temps et recharge la liste', async () => {
  let retire = false;
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /souscriptions/devis/devis-1': () => json(devis(pieces)),
    'GET /moyens-paiement': () => json(retire ? ['WAVE'] : ['WAVE', 'CARTE']),
    'POST /souscriptions/devis/devis-1/paiements': () => { retire = true; return json({ code: 'MOYEN_PAIEMENT_NON_AUTORISE', status: 422, title: 'x', type: 'x' }, 422); },
  });
  await rendreApp(fetchFn, '/souscription/paiement/devis-1', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('moyen-CARTE'));
  await fireEvent.press(screen.getByTestId('confirmer-paiement'));
  expect(await screen.findByText("Ce moyen de paiement n'est plus proposé : choisissez-en un autre.")).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('moyen-CARTE')).toBeNull());
  expect(screen.getByTestId('confirmer-paiement')).toBeDisabled();
});
