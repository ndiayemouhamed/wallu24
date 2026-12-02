import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CONNECTE, fauxServeur, JETONS, json, MOI_CLIENT, rendreApp } from './outils';

// Téléphone avec Face ID, trousseau en mémoire (l'invite biométrique est simulée par `refus`).
const mockTrousseau = new Map<string, string>();
const mockEtat = { refus: false };
jest.mock('expo-local-authentication', () => ({
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 },
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  supportedAuthenticationTypesAsync: async () => [2],
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (cle: string, o?: { requireAuthentication?: boolean }) => {
    if (o?.requireAuthentication && mockEtat.refus) throw new Error('User canceled the authentication');
    return mockTrousseau.get(cle) ?? null;
  },
  setItemAsync: async (cle: string, v: string, o?: { requireAuthentication?: boolean }) => {
    if (o?.requireAuthentication && mockEtat.refus) throw new Error('User canceled the authentication');
    mockTrousseau.set(cle, v);
  },
  deleteItemAsync: async (cle: string) => { mockTrousseau.delete(cle); },
}));

const REFRESH = 'r'.repeat(40);
const trousseau = mockTrousseau;
beforeEach(() => { trousseau.clear(); mockEtat.refus = false; });

it('activer Face ID : code vérifié par le serveur, gardé dans le trousseau, interrupteur coché', async () => {
  const { fetchFn, appels } = fauxServeur({ ...CONNECTE, 'POST /me/code-secret/verification': () => new Response(null, { status: 204 }) });
  const r = await rendreApp(fetchFn, '/compte', undefined, REFRESH);
  const ligne = await screen.findByTestId('ligne-biometrie');
  await waitFor(() => expect(ligne.props.accessibilityState).toEqual({ checked: false }));
  expect(screen.getByText('Face ID')).toBeTruthy();

  await fireEvent.press(ligne);
  await waitFor(() => expect(r.getPathname()).toBe('/compte/biometrie'));
  for (const c of '482915') await fireEvent.press(screen.getByTestId(`touche-${c}`));
  expect(await screen.findByText('Face ID activé')).toBeTruthy();
  expect(appels.find((a) => a.chemin === '/me/code-secret/verification')?.corps).toEqual({ pin: '482915' });
  expect(JSON.parse(trousseau.get('walloo24.biometrie')!)).toEqual({ telephone: '+221774120815', pin: '482915' });

  await fireEvent.press(screen.getByTestId('terminer'));
  await waitFor(() => expect(screen.getByTestId('ligne-biometrie').props.accessibilityState).toEqual({ checked: true }));
  await fireEvent.press(screen.getByTestId('ligne-biometrie'));
  await waitFor(() => expect(trousseau.size).toBe(0));
});

it('activer Face ID : code faux, rien n\'est gardé', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'POST /me/code-secret/verification': () => json({ status: 422, code: 'CODE_SECRET_INCORRECT', title: 'x', type: 'x', detail: 'x' }, 422),
  });
  await rendreApp(fetchFn, '/compte/biometrie', undefined, REFRESH);
  await screen.findByText('Activer Face ID');
  for (const c of '000000') await fireEvent.press(screen.getByTestId(`touche-${c}`));
  expect(await screen.findByText(/Après 3 erreurs/)).toBeTruthy();
  expect(trousseau.size).toBe(0);
});

it('connexion avec Face ID : numéro prérempli, connexion sans taper le code', async () => {
  trousseau.set('walloo24.biometrie.telephone', '+221774120815');
  trousseau.set('walloo24.biometrie', JSON.stringify({ telephone: '+221774120815', pin: '482915' }));
  const { fetchFn, appels } = fauxServeur({ 'POST /auth/login': () => json(JETONS), 'GET /me': () => json(MOI_CLIENT), 'GET /compagnies': () => json([]), 'GET /branches': () => json([]), 'GET /contrats': () => json({ page: 0, taille: 100, totalElements: 0, totalPages: 0, contenu: [] }) });
  const r = await rendreApp(fetchFn, '/compte/connexion');
  await fireEvent.press(await screen.findByTestId('connexion-biometrie'));
  await waitFor(() => expect(r.getPathname()).toBe('/'));
  expect(appels.find((a) => a.chemin === '/auth/login')?.corps).toMatchObject({ telephone: '+221774120815', pin: '482915' });
});

it('connexion avec Face ID : code changé ailleurs, Face ID désactivé', async () => {
  trousseau.set('walloo24.biometrie.telephone', '+221774120815');
  trousseau.set('walloo24.biometrie', JSON.stringify({ telephone: '+221774120815', pin: '482915' }));
  const { fetchFn } = fauxServeur({ 'POST /auth/login': () => json({ status: 401, code: 'IDENTIFIANTS_INVALIDES', title: 'x', type: 'x' }, 401) });
  await rendreApp(fetchFn, '/compte/connexion');
  await fireEvent.press(await screen.findByTestId('connexion-biometrie'));
  expect(await screen.findByText(/Votre code secret a changé/)).toBeTruthy();
  expect(screen.queryByTestId('connexion-biometrie')).toBeNull();
  expect(trousseau.has('walloo24.biometrie.telephone')).toBe(false);
});

it('connexion avec Face ID annulée : rien ne se passe', async () => {
  trousseau.set('walloo24.biometrie.telephone', '+221774120815');
  trousseau.set('walloo24.biometrie', JSON.stringify({ telephone: '+221774120815', pin: '482915' }));
  mockEtat.refus = true;
  const { fetchFn, appels } = fauxServeur({});
  await rendreApp(fetchFn, '/compte/connexion');
  await fireEvent.press(await screen.findByTestId('connexion-biometrie'));
  expect(appels.filter((a) => a.chemin === '/auth/login')).toEqual([]);
  expect(screen.getByTestId('connexion-biometrie')).toBeTruthy();
});
