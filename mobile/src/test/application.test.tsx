import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { creerApi } from '../api/client';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurApplication, lienAbsolu, useFonctionnalite } from '../application/ContexteApplication';
import { comparerVersions, NOUVEAUTES, nouveautesDepuis, VERSION_APP } from '../application/nouveautes';
import { memoireTest } from '../application/stockage';
import { coffreMemoire } from '../session/coffre';
import { Texte } from '../ui/composants';
import { fauxServeur, json } from './outils';

function Sonde() {
  return <Texte>{useFonctionnalite('declaration_sinistre') ? 'flag actif' : 'flag inactif'}</Texte>;
}

async function monter(config: unknown, versionVue: string | null) {
  const { fetchFn, appels } = fauxServeur({ 'GET /application/configuration': () => json(config) });
  const memoires = { configuration: memoireTest(), versionVue: memoireTest(versionVue) };
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <FournisseurApi api={creerApi('http://test', fetchFn, coffreMemoire())}>
        <FournisseurApplication memoires={memoires}><Sonde /></FournisseurApplication>
      </FournisseurApi>
    </SafeAreaProvider>,
  );
  return { appels, memoires };
}

const A_JOUR = { fonctionnalites: { declaration_sinistre: true }, miseAJour: { etat: 'A_JOUR' } };

describe('Versions et notes', () => {
  it('compare les versions et ne montre rien au premier lancement', () => {
    expect(comparerVersions('1.10.0', '1.9.3')).toBeGreaterThan(0);
    expect(nouveautesDepuis(null)).toEqual([]);
    expect(nouveautesDepuis(VERSION_APP)).toEqual([]);
    expect(nouveautesDepuis('0.0.1')).toEqual(NOUVEAUTES);
  });

  it('garde les notes de version rangées, de la plus récente à la plus ancienne, sans doublon', () => {
    for (let i = 1; i < NOUVEAUTES.length; i++) expect(comparerVersions(NOUVEAUTES[i - 1].version, NOUVEAUTES[i].version)).toBeGreaterThan(0);
    for (const n of NOUVEAUTES) {
      expect(n.version).toMatch(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/);
      expect(n.points.length).toBeGreaterThan(0);
    }
  });
});

describe("Configuration de l'application", () => {
  it('lit les feature flags du serveur avec la plateforme et la version', async () => {
    const { appels, memoires } = await monter(A_JOUR, VERSION_APP);
    expect(await screen.findByText('flag actif')).toBeTruthy();
    const url = appels.find((a) => a.chemin === '/application/configuration');
    expect(url).toBeTruthy();
    await waitFor(() => expect(memoires.configuration.valeur()).toContain('declaration_sinistre'));
    expect(screen.queryByText('Quoi de neuf ?')).toBeNull();
  });

  it("montre « Quoi de neuf » une fois après une mise à jour", async () => {
    const { memoires } = await monter(A_JOUR, '0.0.1');
    expect(await screen.findByText('Quoi de neuf ?')).toBeTruthy();
    expect(screen.getByText(NOUVEAUTES[0].points[0])).toBeTruthy();
    await fireEvent.press(screen.getByTestId('compris'));
    await waitFor(() => expect(screen.queryByText('Quoi de neuf ?')).toBeNull());
    expect(memoires.versionVue.valeur()).toBe(VERSION_APP);
  });

  it('retient la version au premier lancement, sans rien montrer', async () => {
    const { memoires } = await monter(A_JOUR, null);
    await waitFor(() => expect(memoires.versionVue.valeur()).toBe(VERSION_APP));
    expect(screen.queryByText('Quoi de neuf ?')).toBeNull();
  });

  it('bloque une version trop ancienne et ouvre le lien de téléchargement', async () => {
    const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await monter({ fonctionnalites: {}, miseAJour: { etat: 'OBLIGATOIRE', lien: 'https://expo.dev/apk' } }, VERSION_APP);
    expect(await screen.findByText('Mise à jour nécessaire')).toBeTruthy();
    expect(screen.queryByTestId('plus-tard')).toBeNull();
    expect(screen.getByText('flag inactif')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('mettre-a-jour'));
    expect(ouvrir).toHaveBeenCalledWith('https://expo.dev/apk');
  });

  it("ouvre la dernière version Expo par l'API quand le lien est un chemin", () => {
    expect(lienAbsolu('/application/telechargement/android', 'https://api.walloo24.tech')).toBe('https://api.walloo24.tech/application/telechargement/android');
    expect(lienAbsolu('/application/telechargement/android', '/api')).toBe('/api/application/telechargement/android');
    expect(lienAbsolu('https://expo.dev/x')).toBe('https://expo.dev/x');
  });

  it('propose une mise à jour conseillée, refusable', async () => {
    await monter({ fonctionnalites: {}, miseAJour: { etat: 'CONSEILLEE', lien: 'https://expo.dev/apk' } }, VERSION_APP);
    expect(await screen.findByText('Nouvelle version disponible')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('plus-tard'));
    await waitFor(() => expect(screen.queryByText('Nouvelle version disponible')).toBeNull());
  });
});
