import type { ErrorEvent } from '@sentry/react-native';
import { filtrerEvenement, filtrerFilAriane, masquer, masquerUrl } from '../application/filtreSentry';
import { demarrerSentry, lireConfigurationSentry } from '../application/sentry';

const mockInit = jest.fn();
jest.mock('@sentry/react-native', () => ({ init: (...args: unknown[]) => mockInit(...args) }));

describe('filtre Sentry (aucune donnée personnelle)', () => {
  it.each([
    ['Client +221 77 123 45 67 introuvable', 'Client [numero] introuvable'],
    ['appel 771234567', 'appel [numero]'],
    ['CNI 1234567890123', 'CNI [numero]'],
    ['plaque DK-1234-AB refusée', 'plaque [plaque] refusée'],
    ['plaque AA 123 BC', 'plaque [plaque]'],
    ['passeport A01234567', 'passeport [piece]'],
    ['châssis VF1RFB00X56789012', 'châssis [chassis]'],
    ['écrire à awa.diop@exemple.sn', 'écrire à [email]'],
    ['Authorization: Bearer abc.def-ghi', 'Authorization: Bearer [jeton]'],
    ['jeton eyJhbGciOi.eyJzdWIi.c2ln', 'jeton [jeton]'],
  ])('masque « %s »', (entree, attendu) => {
    expect(masquer(entree)).toBe(attendu);
  });

  it('garde les montants et les messages ordinaires', () => {
    expect(masquer('Prime 6 000 000 XOF, code 404')).toBe('Prime 6 000 000 XOF, code 404');
  });

  it('retire les paramètres des adresses', () => {
    expect(masquerUrl('https://api.walloo24.tech/vehicules/DK-1234-AB?telephone=771234567#x')).toBe('https://api.walloo24.tech/vehicules/[plaque]');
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
