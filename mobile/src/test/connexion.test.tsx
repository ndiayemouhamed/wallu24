import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { fauxServeur, json, JETONS, MOI_CLIENT, rendreApp } from './outils';

const taper = async (code: string) => { for (const c of code) await fireEvent.press(screen.getByTestId(`touche-${c}`)); };

it('se connecte avec le téléphone et le code secret, après un code faux', async () => {
  let essais = 0;
  const { fetchFn, appels } = fauxServeur({
    'GET /compagnies': () => json([]),
    'POST /auth/login': () => (++essais === 1
      ? json({ code: 'IDENTIFIANTS_INVALIDES', status: 401, title: 'x', type: 'x' }, 401)
      : json(JETONS)),
    'GET /me': () => json(MOI_CLIENT),
  });
  const r = await rendreApp(fetchFn, '/compte/connexion');
  await fireEvent.changeText(screen.getByTestId('telephone'), '77 412 08 15');
  await taper('111111');
  expect(await screen.findByText(/Numéro ou code secret incorrect/)).toBeTruthy();
  await taper('482915');
  await waitFor(() => expect(r.getPathname()).toBe('/'));
  expect(appels.filter((a) => a.chemin === '/auth/login').at(-1)?.corps).toMatchObject({ type: 'TELEPHONE_PIN', telephone: '+221774120815', pin: '482915' });
  expect(await screen.findByText('Karim SY')).toBeTruthy();
});
