import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { appliquerMiseAJour, miseAJourPossible, telechargerMiseAJour } from '../application/miseAJourSilencieuse';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

const u = jest.mocked(Updates);
const g = globalThis as { __DEV__?: boolean };

describe('Mises à jour silencieuses', () => {
  beforeEach(() => { g.__DEV__ = false; jest.clearAllMocks(); });
  afterEach(() => { g.__DEV__ = true; jest.restoreAllMocks(); });

  it('ne fait rien sur le web ni en développement', async () => {
    g.__DEV__ = true;
    expect(miseAJourPossible()).toBe(false);
    g.__DEV__ = false;
    jest.replaceProperty(Platform, 'OS', 'web');
    expect(await telechargerMiseAJour()).toBe(false);
    await appliquerMiseAJour();
    expect(u.checkForUpdateAsync).not.toHaveBeenCalled();
    expect(u.reloadAsync).not.toHaveBeenCalled();
  });

  it('télécharge la nouvelle version quand il y en a une', async () => {
    u.checkForUpdateAsync.mockResolvedValue({ isAvailable: true } as never);
    u.fetchUpdateAsync.mockResolvedValue({ isNew: true } as never);
    expect(await telechargerMiseAJour()).toBe(true);
    u.checkForUpdateAsync.mockResolvedValue({ isAvailable: false } as never);
    expect(await telechargerMiseAJour()).toBe(false);
    expect(u.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('reste silencieuse sans réseau', async () => {
    u.checkForUpdateAsync.mockRejectedValue(new Error('hors ligne'));
    expect(await telechargerMiseAJour()).toBe(false);
    u.reloadAsync.mockRejectedValue(new Error('pas de version téléchargée'));
    await expect(appliquerMiseAJour()).resolves.toBeUndefined();
    expect(u.reloadAsync).toHaveBeenCalled();
  });
});
