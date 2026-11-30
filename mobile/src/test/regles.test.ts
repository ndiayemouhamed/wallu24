import { appeler, referenceCourte } from '../api/client';
import { bornerCv, formaterSaisie, lireMontant, REPONSES_VIDES, verifierVehicule } from '../simulation/regles';

describe('Saisie de la simulation', () => {
  it('lit et formate les montants', () => {
    expect(lireMontant('6 000 000')).toBe(6_000_000);
    expect(lireMontant('6.000.000 F CFA')).toBe(6_000_000);
    expect(lireMontant('six')).toBeNull();
    expect(formaterSaisie('0006000000')).toBe('6 000 000');
    expect(formaterSaisie('12a3')).toBe('123');
    expect(formaterSaisie('')).toBe('');
  });
  it('borne la puissance entre 1 et 50 CV', () => {
    expect(bornerCv(0)).toBe(1);
    expect(bornerCv(51)).toBe(50);
    expect(bornerCv(8)).toBe(8);
  });
  it('demande le carburant et la valeur', () => {
    expect(verifierVehicule(REPONSES_VIDES)).toEqual({
      energie: 'Touchez le carburant de votre voiture',
      valeur: 'Écrivez la valeur, par exemple 5 000 000',
    });
    expect(verifierVehicule({ ...REPONSES_VIDES, energie: 'DIESEL', valeur: '6 000 000' })).toEqual({});
    expect(verifierVehicule({ ...REPONSES_VIDES, energie: 'DIESEL', valeur: '60 000 000 000' }).valeur).toMatch(/zéros/);
  });
});

describe('Classement des échecs d\'appel', () => {
  const rep = (status: number, corps: unknown = {}, entetes: Record<string, string> = {}) =>
    async () => ({ error: corps, response: new Response(null, { status, headers: entetes }) });
  it('sépare réseau, attente, saisie et serveur', async () => {
    expect(await appeler(async () => { throw new TypeError('Network request failed'); })).toEqual({ ok: false, panne: { type: 'reseau' } });
    expect(await appeler(rep(429, {}, { 'Retry-After': '42' }))).toEqual({ ok: false, panne: { type: 'attente', secondes: 42 } });
    expect((await appeler(rep(422, { code: 'CATEGORIE_NON_SUPPORTEE' }))) as unknown).toMatchObject({ panne: { type: 'saisie' } });
    expect(await appeler(rep(500, { instance: 'urn:uuid:0d6c1a2e-0000-4000-8000-7f3a21c9' }))).toEqual({ ok: false, panne: { type: 'serveur', reference: '7F3A-21C9' } });
  });
  it('fabrique une référence lisible même sans instance', () => {
    expect(referenceCourte(null)).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
  });
});
