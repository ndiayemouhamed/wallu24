import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { codeTropSimple } from '../compte/outils';
import { numeroLisible } from '../session/telephone';
import { CONNECTE, fauxServeur, json, rendreApp } from './outils';

const REFRESH = 'r'.repeat(40);
const connecte = async (url: string, routes = {}) => {
  const serveur = fauxServeur({ ...CONNECTE, ...routes });
  return { ...serveur, r: await rendreApp(serveur.fetchFn, url, undefined, REFRESH) };
};

it('paramètres : profil, groupes et liens vers chaque écran', async () => {
  const { r } = await connecte('/compte');
  expect(await screen.findByText('Karim SY')).toBeTruthy();
  expect(screen.getByText('+221 77 412 08 15')).toBeTruthy();
  for (const t of ['Partager', 'Assistance', 'Sécurité']) expect(screen.getByText(t)).toBeTruthy();
  // Retirés à la demande : moyens de paiement, langue, informations personnelles, rappels.
  for (const t of ['Moyens de paiement', 'Langue', 'Informations personnelles', "Rappels d'échéance"]) expect(screen.queryByText(t)).toBeNull();
  expect(await screen.findByLabelText('Face ID / empreinte, indisponible sur ce téléphone')).toBeTruthy();

  const cibles: [string, string][] = [
    ['ligne-parrainage', '/compte/parrainage'], ['ligne-code-promo', '/compte/code-promo'], ['ligne-service-client', '/compte/service-client'],
    ['ligne-faq', '/compte/faq'], ['ligne-modifier-code', '/compte/modifier-code'], ['ligne-appareils', '/compte/appareils'], ['lien-supprimer', '/compte/supprimer'],
    ['lien-conditions', '/compte/conditions'], ['lien-confidentialite', '/compte/confidentialite'],
  ];
  for (const [id, chemin] of cibles) {
    await fireEvent.press(screen.getByTestId(id));
    await waitFor(() => expect(r.getPathname()).toBe(chemin));
    await fireEvent.press(screen.getByTestId('retour-parametres'));
    await waitFor(() => expect(r.getPathname()).toBe('/compte'));
  }
});

it('déconnexion : confirmation, appel de /auth/logout, retour à l\'accueil invité', async () => {
  const { r, appels } = await connecte('/compte', { 'POST /auth/logout': () => new Response(null, { status: 204 }), 'GET /compagnies': () => json([]), 'GET /branches': () => json([]) });
  await fireEvent.press(await screen.findByTestId('ligne-deconnexion'));
  expect(await screen.findByText('Se déconnecter ?')).toBeTruthy();
  expect(screen.getAllByText('77 412 08 15').length).toBeGreaterThan(1);
  await fireEvent.press(screen.getByTestId('confirmer-deconnexion'));
  await waitFor(() => expect(appels.some((a) => a.methode === 'POST' && a.chemin === '/auth/logout')).toBe(true));
  await waitFor(() => expect(r.getPathname()).toBe('/'));
  expect(await screen.findByText('Gratuit, sans créer de compte')).toBeTruthy();
});

it('modifier le code : contrôles locaux, puis PUT /me/code-secret', async () => {
  const { appels } = await connecte('/compte/modifier-code', { 'PUT /me/code-secret': () => new Response(null, { status: 204 }) });
  const taper = async (code: string) => { for (const c of code) await fireEvent.press(screen.getByTestId(`touche-${c}`)); };
  expect(await screen.findByText('Tapez votre code actuel')).toBeTruthy();
  await taper('482915');
  expect(screen.getByText('Choisissez un nouveau code')).toBeTruthy();
  await taper('482915');
  expect(screen.getByText("Choisissez un code différent de l'actuel.")).toBeTruthy();
  await taper('123456');
  expect(screen.getByText(/Code trop simple/)).toBeTruthy();
  await taper('730284');
  expect(screen.getByText('Retapez le nouveau code')).toBeTruthy();
  await taper('730285');
  expect(screen.getByText('Les deux codes sont différents. Recommencez.')).toBeTruthy();
  await taper('730284');
  await taper('730284');
  expect(await screen.findByText('Code secret changé')).toBeTruthy();
  expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({ pinActuel: '482915', nouveauPin: '730284' });
});

it('modifier le code : code actuel faux, on recommence au début', async () => {
  await connecte('/compte/modifier-code', {
    'PUT /me/code-secret': () => json({ status: 422, code: 'CODE_SECRET_INCORRECT', title: 'x', type: 'x', detail: 'Code secret incorrect.' }, 422),
  });
  const taper = async (code: string) => { for (const c of code) await fireEvent.press(screen.getByTestId(`touche-${c}`)); };
  await screen.findByText('Tapez votre code actuel');
  await taper('000000'); await taper('730284'); await taper('730284');
  expect(await screen.findByText(/Après 3 erreurs, le compte est bloqué 15 minutes/)).toBeTruthy();
  expect(screen.getByText('Tapez votre code actuel')).toBeTruthy();
});

it("appareils : liste, déconnexion d'un appareil et des autres", async () => {
  let liste = [
    { id: 'a1', appareil: 'iPhone 13 · iOS 18', connecteLe: '2026-11-01T08:00:00Z', derniereActivite: '2026-12-02T08:00:00Z', actuel: true },
    { id: 'a2', appareil: 'Tecno Spark · Android 13', connecteLe: '2026-10-01T08:00:00Z', derniereActivite: '2026-11-28T18:42:00Z', actuel: false },
    { id: 'a3', appareil: 'Galaxy Tab · Android 12', connecteLe: '2026-09-01T08:00:00Z', derniereActivite: '2026-11-20T10:05:00Z', actuel: false },
  ];
  const { appels } = await connecte('/compte/appareils', {
    'GET /me/appareils': () => json(liste),
    'DELETE /me/appareils/a2': () => { liste = liste.filter((a) => a.id !== 'a2'); return new Response(null, { status: 204 }); },
    'POST /me/appareils/deconnexion-autres': () => { liste = liste.filter((a) => a.actuel); return json({ appareilsDeconnectes: 1 }); },
  });
  expect(await screen.findByTestId('cet-appareil')).toBeTruthy();
  expect(screen.getByText('Tecno Spark')).toBeTruthy();
  expect(screen.getByText('Android 13 · 28/11/2026, 18:42')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('deconnecter-a2'));
  await waitFor(() => expect(screen.queryByText('Tecno Spark')).toBeNull());
  await fireEvent.press(screen.getByTestId('deconnecter-autres'));
  await waitFor(() => expect(screen.queryByText('Galaxy Tab')).toBeNull());
  expect(screen.queryByTestId('deconnecter-autres')).toBeNull();
  expect(appels.filter((a) => a.methode !== 'GET').map((a) => `${a.methode} ${a.chemin}`)).toEqual(expect.arrayContaining(['DELETE /me/appareils/a2', 'POST /me/appareils/deconnexion-autres']));
});

it('service client : appel, WhatsApp et rappel avec les coordonnées du back office', async () => {
  const ouvrir = jest.spyOn(require('react-native').Linking, 'openURL').mockResolvedValue(true);
  await connecte('/compte/service-client', { 'GET /assistance': () => json({ telephone: '+221338001020', whatsapp: '+221771234567', horaires: 'du lundi au samedi, de 8 h à 20 h' }) });
  expect(await screen.findByText('33 800 10 20')).toBeTruthy();
  expect(screen.getByTestId('horaires')).toHaveTextContent('Ouvert du lundi au samedi, de 8 h à 20 h');
  await fireEvent.press(screen.getByTestId('appeler'));
  await fireEvent.press(screen.getByTestId('rappel'));
  expect(ouvrir).toHaveBeenNthCalledWith(1, 'tel:+221338001020');
  expect(ouvrir.mock.calls[1][0]).toBe(`https://wa.me/221771234567?text=${encodeURIComponent('Bonjour Walloo24, pouvez-vous me rappeler au 77 412 08 15 ? Merci.')}`);
  ouvrir.mockRestore();
});

it('service client : rien de réglé, lignes inactives', async () => {
  await connecte('/compte/service-client', { 'GET /assistance': () => json({}) });
  expect(await screen.findByLabelText('Appeler, bientôt disponible')).toBeTruthy();
  expect(screen.getByText('Le numéro du service client sera bientôt affiché ici.')).toBeTruthy();
});

it('FAQ : recherche sans accents, réponse dépliée', async () => {
  await connecte('/compte/faq');
  expect(await screen.findByText(/elle apparaît dans Mes contrats/)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('champ-recherche'), 'PRIX garanti');
  expect(screen.getByText('Mon prix va-t-il changer ?')).toBeTruthy();
  expect(screen.queryByText('Où trouver mon attestation ?')).toBeNull();
  expect(screen.getByText(/garanti 30 minutes/)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('champ-recherche'), 'zzz');
  expect(screen.getByTestId('aucune-question')).toBeTruthy();
});

it("code promo : rien n'est envoyé tant que l'API n'existe pas", async () => {
  const { appels } = await connecte('/compte/code-promo');
  await fireEvent.changeText(await screen.findByTestId('champ-code-promo'), 'bien venue');
  expect(screen.getByDisplayValue('BIENVENUE')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('appliquer'));
  expect(screen.getByTestId('avis-bientot')).toBeTruthy();
  expect(appels.filter((a) => a.methode !== 'GET' && a.chemin !== '/auth/refresh')).toEqual([]);
});

it("supprimer : case à cocher, code secret, puis retour à l'accueil sans compte", async () => {
  const { r, appels } = await connecte('/compte/supprimer', {
    'POST /me/suppression': () => new Response(null, { status: 204 }),
    'POST /auth/logout': () => new Response(null, { status: 204 }), 'GET /branches': () => json([]),
  });
  await fireEvent.press(await screen.findByTestId('supprimer'));
  expect(screen.queryByTestId('titre-code')).toBeNull();
  await fireEvent.press(screen.getByTestId('case-compris'));
  await fireEvent.press(screen.getByTestId('supprimer'));
  expect(screen.getByTestId('titre-code')).toBeTruthy();
  for (const c of '482915') await fireEvent.press(screen.getByTestId(`touche-${c}`));
  await waitFor(() => expect(r.getPathname()).toBe('/'));
  expect(appels.find((a) => a.chemin === '/me/suppression')?.corps).toEqual({ pin: '482915' });
  expect(await screen.findByText('Gratuit, sans créer de compte')).toBeTruthy();
});

it('outils : numéro lisible et code trop simple', () => {
  expect(numeroLisible('+221774120815')).toBe('77 412 08 15');
  expect(numeroLisible('+33612345678')).toBe('+33612345678');
  expect(numeroLisible(null)).toBe('');
  for (const c of ['111111', '123456', '987654', '456789']) expect(codeTropSimple(c)).toBe(true);
  for (const c of ['482915', '112233', '123455']) expect(codeTropSimple(c)).toBe(false);
});
