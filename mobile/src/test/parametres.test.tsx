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
  expect(screen.getByLabelText('Face ID / empreinte, bientôt disponible')).toBeTruthy();

  const cibles: [string, string][] = [
    ['ligne-parrainage', '/compte/parrainage'], ['ligne-code-promo', '/compte/code-promo'], ['ligne-service-client', '/compte/service-client'],
    ['ligne-faq', '/compte/faq'], ['ligne-modifier-code', '/compte/modifier-code'], ['ligne-appareils', '/compte/appareils'], ['lien-supprimer', '/compte/supprimer'],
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

it('modifier le code : refuse le même code et un code trop simple, puis dit que rien n\'a changé', async () => {
  await connecte('/compte/modifier-code');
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
  expect(screen.getByTestId('avis-bientot')).toBeTruthy();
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

it('code promo et suppression : rien n\'est envoyé tant que l\'API n\'existe pas', async () => {
  const { appels } = await connecte('/compte/code-promo');
  await fireEvent.changeText(await screen.findByTestId('champ-code-promo'), 'bien venue');
  expect(screen.getByDisplayValue('BIENVENUE')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('appliquer'));
  expect(screen.getByTestId('avis-bientot')).toBeTruthy();
  expect(appels.filter((a) => a.methode !== 'GET' && a.chemin !== '/auth/refresh')).toEqual([]);
});

it('supprimer : bouton inactif tant que la case n\'est pas cochée', async () => {
  await connecte('/compte/supprimer');
  await fireEvent.press(await screen.findByTestId('supprimer'));
  expect(screen.queryByTestId('avis-bientot')).toBeNull();
  await fireEvent.press(screen.getByTestId('case-compris'));
  await fireEvent.press(screen.getByTestId('supprimer'));
  expect(screen.getByTestId('avis-bientot')).toBeTruthy();
});

it('outils : numéro lisible et code trop simple', () => {
  expect(numeroLisible('+221774120815')).toBe('77 412 08 15');
  expect(numeroLisible('+33612345678')).toBe('+33612345678');
  expect(numeroLisible(null)).toBe('');
  for (const c of ['111111', '123456', '987654', '456789']) expect(codeTropSimple(c)).toBe(true);
  for (const c of ['482915', '112233', '123455']) expect(codeTropSimple(c)).toBe(false);
});
