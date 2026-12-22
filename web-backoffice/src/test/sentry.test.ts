import type { ErrorEvent } from '@sentry/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  anonymiser, anonymiserSansTronquer, lancerSentry, LONGUEUR_MAX, MARQUE_TRONQUE, nettoyerEvenement, nettoyerMiette,
} from '../commun/sentry';

// Jeu de cas commun au backend, au back office et à l'application (règles identiques partout).
// Lu par Vite à l'exécution des tests : rien n'est importé au build (image Docker sans docs/).
const fichiers = import.meta.glob<{ cas: { entree: string; attendu: string }[] }>('../../../docs/sentry/cas-masquage.json', {
  eager: true, import: 'default',
});
const cas = Object.values(fichiers).flatMap((f) => f.cas);

const { init } = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock('@sentry/react', () => ({ init }));

function repondre(corps: unknown, type = 'application/json', ok = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, headers: new Headers({ 'content-type': type }), json: async () => corps }));
}

describe('Sentry du back office : anonymisation', () => {
  it('lit le jeu de cas commun', () => {
    expect(cas.length).toBeGreaterThan(20);
  });

  it.each(cas.map((c) => [c.entree, c.attendu]))('« %s » → « %s »', (entree, attendu) => {
    expect(anonymiser(entree)).toBe(attendu);
  });

  it('coupe les textes trop longs sans laisser de numéro partiel', () => {
    const coupe = anonymiser(`${'x'.repeat(LONGUEUR_MAX - 5)} 771234567 suite`);
    expect(coupe.endsWith(MARQUE_TRONQUE)).toBe(true);
    expect(coupe.length).toBeLessThanOrEqual(LONGUEUR_MAX + MARQUE_TRONQUE.length);
    expect(coupe).not.toMatch(/\d/);
    expect(anonymiser('court')).toBe('court');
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
    anonymiserSansTronquer(texte.slice(0, 1_000));
    let debut = performance.now();
    anonymiser(texte);
    expect(performance.now() - debut).toBeLessThan(100);
    // Même sans la coupe à LONGUEUR_MAX, les expressions restent linéaires (quadratique : plusieurs secondes).
    debut = performance.now();
    anonymiserSansTronquer(texte);
    expect(performance.now() - debut).toBeLessThan(500);
  });

  it('retire les paramètres des changements de page (from, to)', () => {
    const miette = nettoyerMiette({
      category: 'navigation',
      data: { from: '/compte/inscription?suite=%2F', to: '/compte/code?demo=482915&telephone=77+412+08+15#haut' },
    });
    expect(miette.data).toEqual({ from: '/compte/inscription', to: '/compte/code' });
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
