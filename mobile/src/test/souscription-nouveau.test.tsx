import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, devis, fauxServeur, json, rendreApp, VOITURE } from './outils';

it("demande la plaque si elle manque, et signale un véhicule déjà assuré", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'POST /souscriptions/devis': () => json({ code: 'VEHICULE_DEJA_ASSURE', status: 409, title: 'x', type: 'x' }, 409) });
  await rendreApp(fetchFn, '/souscription/nouveau?compagnie=AXA', VOITURE, 'r'.repeat(40));
  const champ = await screen.findByTestId('immatriculation');
  expect(screen.getByTestId('voir-devis')).toBeDisabled();
  await fireEvent.changeText(champ, 'dk 4821 bc');
  await fireEvent.press(screen.getByTestId('voir-devis'));
  expect(await screen.findByText('Ce véhicule est déjà assuré sur cette période.')).toBeTruthy();
});

it('crée le devis avec la simulation en cours puis ouvre le devis', async () => {
  const { fetchFn, appels } = fauxServeur({ ...CONNECTE, 'POST /souscriptions/devis': () => json(devis(), 201), 'GET /souscriptions/devis/devis-1': () => json(devis()) });
  const r = await rendreApp(fetchFn, '/souscription/nouveau?compagnie=AXA', { ...VOITURE, formule: 'CONFORT' }, 'r'.repeat(40));
  await fireEvent.changeText(await screen.findByTestId('immatriculation'), 'dk-4821-bc');
  await fireEvent.press(screen.getByTestId('voir-devis'));
  await waitFor(() => expect(r.getPathname()).toBe('/souscription/devis/devis-1'));
  expect(appels.find((a) => a.chemin === '/souscriptions/devis')?.corps).toMatchObject({
    compagnie: 'AXA', dureeMois: VOITURE.dureeMois,
    vehicule: { immatriculation: 'DK 4821 BC', annee: 2018, energie: 'ESSENCE', puissanceFiscaleCv: 8, valeurNeuve: 8_000_000, valeurDeclaree: 6_000_000 },
  });
});
