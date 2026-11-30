import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { fauxServeur, json, JETONS, MOI_CLIENT, rendreApp } from './outils';

const taper = async (code: string) => { for (const c of code) await fireEvent.press(screen.getByTestId(`touche-${c}`)); };

it("crée un compte : identité, code reçu par e-mail, code secret, puis retour à l'accueil connecté", async () => {
  let verifications = 0;
  const { fetchFn, appels } = fauxServeur({
    'GET /compagnies': () => json([]),
    'POST /inscriptions': () => json({ id: '11111111-1111-4111-8111-111111111111', telephone: '+221774120815', canal: 'EMAIL',
      destination: 'k•••@gmail.com', expireDans: 600, renvoiDans: 60, renvoisRestants: 3 }, 201),
    'POST /inscriptions/11111111-1111-4111-8111-111111111111/verification': () => (++verifications === 1
      ? json({ code: 'CODE_SMS_INVALIDE', status: 422, title: 'x', type: 'x', detail: 'Code incorrect. Il vous reste 4 essais.' }, 422)
      : new Response(null, { status: 204 })),
    'POST /inscriptions/11111111-1111-4111-8111-111111111111/finalisation': () => json(JETONS, 201),
    'GET /me': () => json(MOI_CLIENT),
  });
  const r = await rendreApp(fetchFn, '/compte/inscription');

  await fireEvent.press(screen.getByTestId('sinscrire'));
  expect(screen.getByText('Écrivez votre nom')).toBeTruthy();
  expect(screen.getByText('Numéro à 9 chiffres, par exemple 77 412 08 15')).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('nom'), 'Sy');
  await fireEvent.changeText(screen.getByTestId('prenom'), 'Karim');
  await fireEvent.changeText(screen.getByTestId('telephone'), '774120815');
  expect(screen.getByTestId('telephone').props.value).toBe('77 412 08 15');
  await fireEvent.changeText(screen.getByTestId('email'), 'karim.sy@gmail.com');
  await fireEvent.press(screen.getByTestId('sinscrire'));
  await waitFor(() => expect(r.getPathname()).toBe('/compte/code'));
  expect(appels.find((a) => a.chemin === '/inscriptions')?.corps).toMatchObject({
    type: 'PARTICULIER', civilite: 'MONSIEUR', nom: 'Sy', prenom: 'Karim', telephone: '+221774120815', email: 'karim.sy@gmail.com' });
  expect(await screen.findByText('Envoyé par e-mail à k•••@gmail.com')).toBeTruthy();

  await taper('000000');
  expect(await screen.findByText('Code incorrect. Il vous reste 4 essais.')).toBeTruthy();
  await taper('482915');
  await waitFor(() => expect(r.getPathname()).toBe('/compte/code-secret'));

  await taper('482915');
  expect(screen.getByTestId('titre-code-secret')).toHaveTextContent('Retapez votre code secret');
  await taper('482916');
  expect(screen.getByText('Les deux codes sont différents. Recommencez.')).toBeTruthy();
  await taper('482915');
  await taper('482915');
  await waitFor(() => expect(r.getPathname()).toBe('/'));
  expect(appels.find((a) => a.chemin.endsWith('/finalisation'))?.corps).toMatchObject({ pin: '482915' });
  expect(await screen.findByText('Karim SY')).toBeTruthy();
});
