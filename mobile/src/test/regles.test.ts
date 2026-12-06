import { appeler, referenceCourte } from '../api/client';
import {
  bornerCv, bornerPlaces, energie, formaterSaisie, libelleCarburant, libelleMoto, lireCylindree, lireMontant, REPONSES_VIDES, signatureTarif,
  verifierMoto, verifierValeurs, verifierVehicule,
} from '../simulation/regles';
import { valeurRequise } from '../simulation/offres';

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
  it('borne les places', () => {
    expect(bornerPlaces(0)).toBe(1);
    expect(bornerPlaces(101)).toBe(100);
  });
  it('traduit le carburant en énergie des barèmes', () => {
    expect(energie({ carburant: 'DIESEL', moteurHybride: null })).toBe('DIESEL');
    expect(energie({ carburant: 'HYBRIDE', moteurHybride: 'ESSENCE' })).toBe('HYBRIDE_ESSENCE');
    expect(energie({ carburant: 'HYBRIDE', moteurHybride: null })).toBeNull();
    expect(libelleCarburant({ carburant: 'HYBRIDE', moteurHybride: 'DIESEL' })).toBe('Hybride gazole');
  });
  it('demande année, carburant et moteur de l\'hybride ; la valeur à part', () => {
    const maintenant = new Date('2026-11-30T12:00:00Z');
    expect(verifierVehicule(REPONSES_VIDES, maintenant)).toEqual({
      annee: "Écrivez l'année, par exemple 2018",
      carburant: 'Touchez le carburant de votre voiture',
    });
    const complet = { ...REPONSES_VIDES, annee: '2018', carburant: 'DIESEL' as const };
    expect(verifierVehicule(complet, maintenant)).toEqual({});
    expect(verifierVehicule({ ...complet, annee: '2028' }, maintenant).annee).toBe('Année entre 1950 et 2027');
    expect(verifierVehicule({ ...complet, carburant: 'HYBRIDE' }, maintenant)).toEqual({ moteurHybride: 'Touchez le moteur : essence ou gazole' });
    expect(verifierValeurs(REPONSES_VIDES)).toEqual({
      valeurNeuve: 'Écrivez la valeur, par exemple 8 000 000',
      valeurDeclaree: 'Écrivez la valeur, par exemple 5 000 000',
    });
    expect(verifierValeurs({ valeurNeuve: '60 000 000 000', valeurDeclaree: '6 000 000' }).valeurNeuve).toMatch(/zéros/);
  });
  it('la valeur de la voiture n\'est requise que pour vol, incendie et avance sur recours', () => {
    const v = { ...REPONSES_VIDES, categorie: 1 };
    expect(valeurRequise(v, ['RC'])).toBe(false);
    expect(valeurRequise(v, ['RC', 'BDG', 'PJ'])).toBe(false);
    expect(valeurRequise(v, ['RC', 'VOL'])).toBe(true);
    expect(valeurRequise({ ...v, valeurNeuve: '8 000 000', valeurDeclaree: '6 000 000' }, ['RC', 'VOL', 'INC'])).toBe(false);
    expect(valeurRequise({ ...v, categorie: 5 }, ['RC', 'VOL'])).toBe(false); // moto : valeur à l'étape 1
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

describe('moto (catégorie 5)', () => {
  const moto = { ...REPONSES_VIDES, brancheId: 1, categorie: 5 };

  it('exige année et cylindrée, la valeur reste facultative', () => {
    expect(verifierMoto(moto, new Date('2026-12-05'))).toEqual({
      annee: "Écrivez l'année, par exemple 2018", cylindree: 'Écrivez la cylindrée, par exemple 125',
    });
    expect(verifierMoto({ ...moto, annee: '2021', cylindree: '125' }, new Date('2026-12-05'))).toEqual({});
    expect(verifierMoto({ ...moto, annee: '2021', cylindree: '0' }).cylindree).toBe('Cylindrée entre 1 et 5000 cm³');
  });

  it('lit la cylindrée et résume la moto', () => {
    expect(lireCylindree('125')).toBe(125);
    expect(lireCylindree('')).toBeNull();
    expect(lireCylindree('6000')).toBeNull();
    expect(libelleMoto({ engin: 'TRIPORTEUR', cylindree: '150' })).toBe('Triporteur · 150 cm³');
    expect(signatureTarif({ ...moto, cylindree: '125' })).not.toBe(signatureTarif({ ...moto, cylindree: '126' }));
  });
});

describe('fiche du véhicule : moto', () => {
  it('montre la cylindrée, pas le carburant ni la puissance', () => {
    const { caracteristiques } = jest.requireActual('../objets/outils') as typeof import('../objets/outils');
    const moto = {
      id: 'o1', immatriculation: 'AB 123 CD', marque: null, modele: null, annee: 2021, puissanceFiscaleCv: 1, finVisiteTechnique: null,
      carteGrise: false, creeLe: '2026-12-05T10:00:00Z', assurance: null,
      vehicule: { categorie: 5, energie: 'ESSENCE', puissanceFiscaleCv: 1, remorque: false, nombrePlaces: 2, valeurNeuve: 0, valeurDeclaree: 0,
        immatriculation: 'AB 123 CD', annee: 2021, cylindreeCm3: 125, engin: 'TRIPORTEUR' },
    } as unknown as Parameters<typeof caracteristiques>[0];
    expect(caracteristiques(moto).map((l) => `${l.libelle}=${l.valeur}`)).toEqual(['Usage=Triporteur', 'Cylindrée=125 cm³', 'Carte grise=Pas encore']);
  });
});
