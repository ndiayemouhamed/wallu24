import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { aujourdhui } from '../simulation/offres';
import { BRANCHES, CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

const page = (contenu: unknown[]) => ({ page: 0, taille: 100, totalElements: contenu.length, totalPages: 1, contenu });
const dans = (jours: number) => { const d = new Date(`${aujourdhui()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10); };

it('client : contrat en cours, renouvellement et accès rapides', async () => {
  const bientot = contrat({ dateDebut: dans(-300), dateFin: dans(12) });
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /branches': () => json(BRANCHES), 'GET /contrats': () => json(page([bientot])) });
  const r = await rendreApp(fetchFn, '/', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Bonjour,')).toBeTruthy();
  expect(screen.getByText('Karim SY')).toBeTruthy();
  expect(await screen.findByTestId('contrat-en-cours')).toBeTruthy();
  expect(screen.getByText('Attestation')).toBeTruthy();
  for (const t of ['Mes simulations', 'Mes contrats', 'Mes objets', 'Sinistres']) expect(screen.getByLabelText(t)).toBeTruthy();
  expect(screen.queryByText('Se connecter')).toBeNull();
  await fireEvent.press(screen.getByText('Renouveler'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
});
