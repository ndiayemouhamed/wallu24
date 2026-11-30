import { appeler, referenceCourte } from '../api/client';
import { bornerCv, bornerPlaces, energie, formaterImmatriculation, formaterSaisie, libelleCarburant, lireMontant, REPONSES_VIDES, verifierVehicule } from '../simulation/regles';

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
  it('borne les places et nettoie l\'immatriculation', () => {
    expect(bornerPlaces(0)).toBe(1);
    expect(bornerPlaces(101)).toBe(100);
    expect(formaterImmatriculation('dk-1234 ab!')).toBe('DK-1234 AB');
  });
  it('traduit le carburant en énergie des barèmes', () => {
    expect(energie({ carburant: 'DIESEL', moteurHybride: null })).toBe('DIESEL');
    expect(energie({ carburant: 'HYBRIDE', moteurHybride: 'ESSENCE' })).toBe('HYBRIDE_ESSENCE');
    expect(energie({ carburant: 'HYBRIDE', moteurHybride: null })).toBeNull();
    expect(libelleCarburant({ carburant: 'HYBRIDE', moteurHybride: 'DIESEL' })).toBe('Hybride gazole');
  });
  it('demande année, carburant, moteur de l\'hybride et les deux valeurs', () => {
    const maintenant = new Date('2026-11-30T12:00:00Z');
    expect(verifierVehicule(REPONSES_VIDES, maintenant)).toEqual({
      annee: "Écrivez l'année, par exemple 2018",
      carburant: 'Touchez le carburant de votre voiture',
      valeurNeuve: 'Écrivez la valeur, par exemple 8 000 000',
      valeurDeclaree: 'Écrivez la valeur, par exemple 5 000 000',
    });
    const complet = { ...REPONSES_VIDES, annee: '2018', carburant: 'DIESEL' as const, valeurNeuve: '8 000 000', valeurDeclaree: '6 000 000' };
    expect(verifierVehicule(complet, maintenant)).toEqual({});
    expect(verifierVehicule({ ...complet, annee: '2028' }, maintenant).annee).toBe('Année entre 1950 et 2027');
    expect(verifierVehicule({ ...complet, carburant: 'HYBRIDE' }, maintenant)).toEqual({ moteurHybride: 'Touchez le moteur : essence ou gazole' });
    expect(verifierVehicule({ ...complet, valeurNeuve: '60 000 000 000' }, maintenant).valeurNeuve).toMatch(/zéros/);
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
