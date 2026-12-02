import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Share } from 'react-native';
import { messageInvitation } from '../compte/outils';
import { CONNECTE, devis, fauxServeur, json, rendreApp } from './outils';

const mockCopie = jest.fn(async (_: string) => true);
jest.mock('expo-clipboard', () => ({ setStringAsync: (t: string) => mockCopie(t) }));

const REFRESH = 'r'.repeat(40);
const CODES = [
  { code: 'BIENVENUE', libelle: 'Bienvenue', pourcentage: 20, debut: '2026-12-01', fin: '2026-12-31', statut: 'DISPONIBLE' },
  { code: 'PARR-7KD2QX', libelle: 'Parrainage Awa', pourcentage: 50, debut: '2026-10-01', fin: '2026-12-30', statut: 'UTILISE', utiliseLe: '2026-11-20T10:00:00Z' },
];

it('code promo : ajouté, message du serveur, liste « Mes codes »', async () => {
  let liste: unknown[] = [];
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE,
    'GET /me/codes-promo': () => json(liste),
    'POST /me/codes-promo': () => { liste = CODES; return json({ type: 'PROMO', message: 'Code ajouté : -20 % sur les frais d\'opération de votre prochain paiement.', code: CODES[0] }, 201); },
  });
  await rendreApp(fetchFn, '/compte/code-promo', undefined, REFRESH);
  await fireEvent.changeText(await screen.findByTestId('champ-code-promo'), 'bien venue');
  await fireEvent.press(screen.getByTestId('appliquer'));
  expect(await screen.findByText(/Code ajouté : -20 %/)).toBeTruthy();
  expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/me/codes-promo')?.corps).toEqual({ code: 'BIENVENUE' });
  expect(await screen.findByTestId('code-BIENVENUE')).toBeTruthy();
  expect(screen.getByText("-20 % · jusqu'au 31/12/2026")).toBeTruthy();
  expect(screen.getByText('-50 % · utilisé le 20/11/2026')).toBeTruthy();
  expect(screen.getByText('Utilisé')).toBeTruthy();
});

it('code promo refusé : la raison du serveur est affichée', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'GET /me/codes-promo': () => json([]),
    'POST /me/codes-promo': () => json({ status: 422, code: 'CODE_PROMO_INVALIDE', title: 'x', type: 'x', detail: 'Ce code a expiré.' }, 422),
  });
  await rendreApp(fetchFn, '/compte/code-promo', undefined, REFRESH);
  await fireEvent.changeText(await screen.findByTestId('champ-code-promo'), 'VIEUX');
  await fireEvent.press(screen.getByTestId('appliquer'));
  expect(await screen.findByText('Ce code a expiré.')).toBeTruthy();
});

it('parrainage : code, copie, partage WhatsApp et filleuls', async () => {
  const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const partager = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'GET /me/parrainage': () => json({ code: 'KARIM24', pourcentage: 50, validiteJours: 90, filleuls: [
      { prenom: 'Awa', initiale: 'N.', statut: 'RECOMPENSE', le: '2026-11-20T10:00:00Z' },
      { prenom: 'Moussa', initiale: 'D.', statut: 'INSCRIT', le: '2026-11-28T10:00:00Z' },
    ] }),
  });
  await rendreApp(fetchFn, '/compte/parrainage', undefined, REFRESH);
  expect(await screen.findByTestId('code-parrainage')).toHaveTextContent('KARIM24');
  expect(screen.getByText(/vous recevez -50 %/)).toBeTruthy();
  expect(screen.getByText('Awa N.')).toBeTruthy();
  expect(screen.getByText('Gagné')).toBeTruthy();
  expect(screen.getByText('En attente')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('copier'));
  expect(mockCopie).toHaveBeenCalledWith('KARIM24');
  expect(await screen.findByText('Copié')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('partager-whatsapp'));
  expect(ouvrir).toHaveBeenCalledWith(`https://wa.me/?text=${encodeURIComponent(messageInvitation('KARIM24'))}`);
  await fireEvent.press(screen.getByTestId('partager'));
  expect(partager).toHaveBeenCalledWith({ message: messageInvitation('KARIM24') });
  ouvrir.mockRestore(); partager.mockRestore();
});

it('devis : la remise du code promo apparaît sous les frais d\'opération', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'GET /souscriptions/devis/devis-1': () => json(devis({ remise: { code: 'BIENVENUE', pourcentage: 20, montant: 739 }, totalAPayer: 76850 })),
  });
  await rendreApp(fetchFn, '/souscription/devis/devis-1', undefined, REFRESH);
  expect(await screen.findByTestId('remise')).toBeTruthy();
  expect(screen.getByText('Code BIENVENUE (-20 %)')).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId('total-a-payer')).toHaveTextContent(/76.850 F/));
});
