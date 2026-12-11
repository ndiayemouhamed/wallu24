import type { ErrorEvent } from '@sentry/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anonymiser, lancerSentry, nettoyerEvenement, nettoyerMiette } from '../commun/sentry';

const { init } = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock('@sentry/react', () => ({ init }));

function repondre(corps: unknown, type = 'application/json', ok = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, headers: new Headers({ 'content-type': type }), json: async () => corps }));
}

describe('Sentry du back office : anonymisation', () => {
  it.each([
    ['Assuré +221 77 123 45 67', 'Assuré [numero]'],
    ['véhicule DK-1234-AB', 'véhicule [plaque]'],
    ['pièce A01234567', 'pièce [piece]'],
    ['VIN VF1RFB00X56789012', 'VIN [chassis]'],
    ['contact awa@exemple.sn', 'contact [email]'],
    ['Bearer abc.def', 'Bearer [jeton]'],
    ['eyJa.eyJb.c', '[jeton]'],
    ['Prime 9 000 000 XOF', 'Prime 9 000 000 XOF'],
  ])('« %s »', (entree, attendu) => {
    expect(anonymiser(entree)).toBe(attendu);
  });

  it('retire utilisateur, cookies, en-têtes, corps et paramètres', () => {
    const evenement = {
      type: undefined,
      message: 'Échec 771234567',
      user: { id: '7', ip_address: '1.2.3.4' },
      exception: { values: [{ value: 'plaque DK-1234-AB' }, {}] },
      breadcrumbs: [{ category: 'fetch', data: { url: '/api/contrats?telephone=771234567', status_code: 500, corps: {} } }],
      extra: { numero: '771234567', n: 1 },
      request: { url: '/contrats?q=DK-1234-AB', method: 'GET', cookies: { a: 'b' }, headers: { Authorization: 'x' } },
    } as ErrorEvent;
    const propre = nettoyerEvenement(evenement);
    expect(propre.user).toBeUndefined();
    expect(propre.message).toBe('Échec [numero]');
    expect(propre.exception?.values?.[0].value).toBe('plaque [plaque]');
    expect(propre.breadcrumbs?.[0].data).toEqual({ url: '/api/contrats', status_code: 500, corps: '[filtré]' });
    expect(propre.extra).toEqual({ numero: '[numero]', n: 1 });
    expect(propre.request).toEqual({ url: '/contrats', method: 'GET' });
    expect(nettoyerMiette({ message: 'awa@exemple.sn' }).message).toBe('[email]');
    expect(nettoyerEvenement({ type: undefined } as ErrorEvent).request).toBeUndefined();
  });
});

describe('Sentry du back office : démarrage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    init.mockReset();
  });

  it('démarre avec le DSN et l’environnement de /sentry.json, sans données personnelles', async () => {
    repondre({ dsn: 'https://cle@o1.ingest.sentry.io/3', environment: 'production', release: 'abc' });
    expect(await lancerSentry()).toBe(true);
    expect(init).toHaveBeenCalledWith(expect.objectContaining({
      dsn: 'https://cle@o1.ingest.sentry.io/3', environment: 'production', release: 'abc', sendDefaultPii: false,
      beforeSend: nettoyerEvenement, beforeBreadcrumb: nettoyerMiette,
    }));
  });

  it.each([
    ['DSN vide (variable absente)', () => repondre({ dsn: '', environment: '', release: '' })],
    ['page HTML (serveur de développement)', () => repondre('<html>', 'text/html')],
    ['erreur HTTP', () => repondre({}, 'application/json', false)],
    ['réseau absent', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('hors ligne')))],
  ])('ne démarre rien : %s', async (_cas, preparer) => {
    preparer();
    expect(await lancerSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it('ne lève jamais d’erreur si le SDK échoue', async () => {
    repondre({ dsn: 'https://cle@o1.ingest.sentry.io/3' });
    init.mockImplementation(() => { throw new Error('bloqué'); });
    expect(await lancerSentry()).toBe(false);
  });
});
