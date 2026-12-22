import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ErrorEvent } from '@sentry/react-native';
import {
  filtrerEvenement, filtrerFilAriane, LONGUEUR_MAX, MARQUE_TRONQUE, masquer, masquerSansTronquer, masquerUrl,
} from '../application/filtreSentry';
import { demarrerSentry, lireConfigurationSentry } from '../application/sentry';

const mockInit = jest.fn();
jest.mock('@sentry/react-native', () => ({ init: (...args: unknown[]) => mockInit(...args) }));

describe('filtre Sentry (aucune donnée personnelle)', () => {
  // Jeu de cas commun au backend, au back office et à l'application (règles identiques partout).
  const { cas } = JSON.parse(readFileSync(join(__dirname, '../../../docs/sentry/cas-masquage.json'), 'utf8')) as {
    cas: { entree: string; attendu: string }[];
  };

  it('lit le jeu de cas commun', () => {
    expect(cas.length).toBeGreaterThan(20);
  });

  it.each(cas.map((c) => [c.entree, c.attendu]))('« %s » → « %s »', (entree, attendu) => {
    expect(masquer(entree)).toBe(attendu);
  });

  it('coupe les textes trop longs sans laisser de numéro partiel', () => {
    const long = `${'x'.repeat(LONGUEUR_MAX - 5)} 771234567 suite`;
    const coupe = masquer(long);
    expect(coupe.endsWith(MARQUE_TRONQUE)).toBe(true);
    expect(coupe.length).toBeLessThanOrEqual(LONGUEUR_MAX + MARQUE_TRONQUE.length);
    expect(coupe).not.toMatch(/\d/);
    expect(masquer('court')).toBe('court');
  });

  it.each([
    ['sans « @ »', 'a'.repeat(100_000)],
    ['mots et points', 'awa.diop-'.repeat(11_000)],
    ['chiffres', '1'.repeat(100_000)],
    ['paramètres', '?a&b=c'.repeat(16_000)],
    ['chiffres et espaces', '1 '.repeat(50_000)],
    ['lettres et chiffres', 'A1'.repeat(50_000)],
    ['UUID et dates', '3f2a9c10-1234-4567-8901-abcdef123456 2026-12-11 10:15:30 '.repeat(1_800)],
  ])('temps linéaire sur 100 000 caractères (%s)', (_cas, texte) => {
    masquerSansTronquer(texte.slice(0, 1_000));
    let debut = performance.now();
    masquer(texte);
    expect(performance.now() - debut).toBeLessThan(100);
    // Même sans la coupe à LONGUEUR_MAX, les expressions restent linéaires (quadratique : plusieurs secondes).
    debut = performance.now();
    masquerSansTronquer(texte);
    expect(performance.now() - debut).toBeLessThan(500);
  });

  it('retire les paramètres des adresses', () => {
    expect(masquerUrl('https://api.walloo24.tech/vehicules/DK-1234-AB?telephone=771234567#x')).toBe('https://api.walloo24.tech/vehicules/[plaque]');
  });

  it('retire les paramètres des changements de page (from, to)', () => {
    const miette = filtrerFilAriane({
      category: 'navigation',
      data: { from: '/compte/inscription?suite=%2F', to: '/compte/code?demo=482915&telephone=77+412+08+15#haut' },
    });
    expect(miette.data).toEqual({ from: '/compte/inscription', to: '/compte/code' });
  });

  it('nettoie un événement complet', () => {
    const evenement = {
      type: undefined,
      message: 'Échec pour 771234567',
      user: { id: '1', ip_address: '1.2.3.4' },
      exception: { values: [{ type: 'Error', value: 'plaque DK-1234-AB' }, { type: 'Error' }] },
      breadcrumbs: [{ category: 'fetch', data: { url: '/api/x?tel=771234567', status_code: 500, corps: { a: 1 } } }, { message: 'awa@exemple.sn' }],
      extra: { numero: '771234567', essai: 2 },
      request: { url: '/souscription?plaque=DK-1234-AB', method: 'POST', cookies: { s: 'x' }, headers: { Authorization: 'Bearer x' }, data: '{}' },
    } as ErrorEvent;
    const filtre = filtrerEvenement(evenement);
    expect(filtre.user).toBeUndefined();
    expect(filtre.message).toBe('Échec pour [numero]');
    expect(filtre.exception?.values?.[0].value).toBe('plaque [plaque]');
    expect(filtre.breadcrumbs?.[0].data).toEqual({ url: '/api/x', status_code: 500, corps: '[filtré]' });
    expect(filtre.breadcrumbs?.[1].message).toBe('[email]');
    expect(filtre.extra).toEqual({ numero: '[numero]', essai: 2 });
    expect(filtre.request).toEqual({ url: '/souscription', method: 'POST' });
  });

  it('accepte un événement minimal', () => {
    expect(filtrerEvenement({ type: undefined } as ErrorEvent)).toEqual({ type: undefined, breadcrumbs: undefined, extra: undefined });
    expect(filtrerFilAriane({})).toEqual({ data: undefined });
  });
});

describe('démarrage de Sentry', () => {
  const fetchOrigine = global.fetch;
  afterEach(() => {
    global.fetch = fetchOrigine;
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    mockInit.mockReset();
  });

  it('ne démarre rien sans DSN (développement, tests, CI)', async () => {
    expect(await demarrerSentry('android')).toBe(false);
    expect(mockInit).not.toHaveBeenCalled();
  });

  it('application installée : DSN de la construction, environnement production par défaut', async () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://cle@o1.ingest.sentry.io/1';
    expect(await demarrerSentry('android')).toBe(true);
    expect(mockInit).toHaveBeenCalledWith(expect.objectContaining({
      dsn: 'https://cle@o1.ingest.sentry.io/1', environment: 'production', sendDefaultPii: false,
      beforeSend: filtrerEvenement, beforeBreadcrumb: filtrerFilAriane,
    }));
  });

  it('web : DSN, environnement et version lus sur /sentry.json', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, headers: { get: () => 'application/json' },
      json: async () => ({ dsn: 'https://cle@o1.ingest.sentry.io/2', environment: 'recette', release: 'abc' }),
    });
    expect(await demarrerSentry('web')).toBe(true);
    expect(mockInit).toHaveBeenCalledWith(expect.objectContaining({ environment: 'recette', release: 'abc' }));
  });

  it('web : réponse qui n’est pas du JSON (serveur de développement) ou réseau absent', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, headers: { get: () => 'text/html' } });
    expect(await lireConfigurationSentry('web')).toEqual({});
    global.fetch = jest.fn().mockRejectedValue(new Error('hors ligne'));
    expect(await lireConfigurationSentry('web')).toEqual({});
  });

  it('ne lève jamais d’erreur si le SDK échoue', async () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://cle@o1.ingest.sentry.io/1';
    mockInit.mockImplementation(() => { throw new Error('module natif absent'); });
    expect(await demarrerSentry('ios')).toBe(false);
  });
});
