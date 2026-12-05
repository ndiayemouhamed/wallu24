import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { creerApi } from '../api/client';
import { FournisseurApi } from '../api/ContexteApi';
import { SuiviReseau } from '../api/reseau';
import { coffreMemoire } from '../session/coffre';
import { BandeauReseau } from '../ui/BandeauReseau';
import { BRANCHES, json } from './outils';

describe('SuiviReseau', () => {
  it('hors ligne quand un appel n’aboutit pas, en ligne dès qu’une réponse arrive (même une erreur 500)', async () => {
    const reseau = new SuiviReseau();
    let coupe = true;
    const fetchFn = reseau.surveiller(async () => { if (coupe) throw new TypeError('Network request failed'); return new Response(null, { status: 500 }); });
    await expect(fetchFn(new Request('http://t/x'))).rejects.toThrow();
    expect(reseau.etat()).toBe('hors_ligne');
    coupe = false;
    await fetchFn(new Request('http://t/x'));
    expect(reseau.etat()).toBe('en_ligne');
  });
  it('un appel annulé par l’écran n’est pas une coupure', async () => {
    const reseau = new SuiviReseau();
    const annule = Object.assign(new Error('annulé'), { name: 'AbortError' });
    await expect(reseau.surveiller(async () => { throw annule; })(new Request('http://t/x'))).rejects.toBe(annule);
    expect(reseau.etat()).toBe('en_ligne');
  });
});

describe('BandeauReseau', () => {
  async function monter() {
    let coupe = false;
    const api = creerApi('http://test', async (r) => {
      if (coupe) throw new TypeError('Network request failed');
      return new URL(r.url).pathname === '/branches' ? json(BRANCHES) : json({}, 404);
    }, coffreMemoire());
    await render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><FournisseurApi api={api}><BandeauReseau /></FournisseurApi></SafeAreaProvider>);
    return { api, couper: (v: boolean) => { coupe = v; } };
  }

  it('n’affiche rien tant que le réseau répond', async () => {
    await monter();
    expect(screen.queryByTestId('bandeau-reseau')).toBeNull();
  });

  it('prévient de la coupure, puis du retour du réseau avec « Réessayer »', async () => {
    jest.useFakeTimers();
    const { api, couper } = await monter();
    couper(true);
    await act(async () => { await api.client.GET('/compagnies').catch(() => undefined); });
    expect(screen.getByText('Pas de connexion internet')).toBeTruthy();
    couper(false);
    await fireEvent.press(screen.getByTestId('bandeau-reessayer'));
    expect(await screen.findByText('Connexion rétablie')).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(3_100); });
    expect(screen.queryByTestId('bandeau-reseau')).toBeNull();
  });

  it('vérifie tout seul toutes les 15 secondes quand le réseau est coupé', async () => {
    jest.useFakeTimers();
    const { api, couper } = await monter();
    couper(true);
    await act(async () => { await api.client.GET('/compagnies').catch(() => undefined); });
    couper(false);
    await act(async () => { jest.advanceTimersByTime(15_000); });
    expect(await screen.findByText('Connexion rétablie')).toBeTruthy();
  });
});
