import {
  ajouterJours, aujourdhui, classerOffres, construireRequete, dateAbregee, dateCourte, dateFin, dateLongue, formulesPour, garantieProposee, prixDepart, vehiculeApi,
  type Resultat,
} from '../simulation/offres';
import { REPONSES_VIDES } from '../simulation/regles';
import { nomFormule } from '../souscription/outils';

const offre = (code: string, total: number, complete = true) => ({
  compagnie: { code, nom: code }, lignes: [{ garantie: { code: 'RC', libelle: 'RC' }, statut: 'ACCORDEE' as const, montant: total },
    ...(complete ? [] : [{ garantie: { code: 'BDG', libelle: 'Bris de glace' }, statut: 'NON_ACCORDEE' as const }])],
  totalPrimeGaranties: total, frais: [], totalFrais: 0, totalPrime: total, complete,
});
const res = (...offres: ReturnType<typeof offre>[]): Resultat => ({ calculeLe: '', dateDebut: '2026-12-01', dureeMois: 12, dureeJours: 0, dateFin: '2027-11-30', devise: 'XOF', offres });

describe('Offres', () => {
  it('construit la requête : hybride, places, valeur neuve et valeur déclarée', () => {
    const r = { ...REPONSES_VIDES, categorie: 1, carburant: 'HYBRIDE' as const, moteurHybride: 'DIESEL' as const, cv: 9, places: 7,
      valeurNeuve: '9\u202f000\u202f000', valeurDeclaree: '6\u202f000\u202f000', remorque: true, immatriculation: 'DK-123-AB', annee: '2019' };
    expect(construireRequete(r, ['RC', 'VOL'], 3, '2026-12-01')).toEqual({
      vehicule: { categorie: 1, energie: 'HYBRIDE_DIESEL', puissanceFiscaleCv: 9, remorque: true, nombrePlaces: 7, valeurNeuve: 9_000_000, valeurDeclaree: 6_000_000, usage: 'PERSONNEL' },
      garanties: ['RC', 'VOL'], dureeMois: 3, dateDebut: '2026-12-01' });
  });
  it('donne le prix de départ parmi les offres complètes', () => {
    expect(prixDepart(res(offre('A', 120), offre('B', 90, false), offre('C', 110)))).toBe(110);
    expect(prixDepart(res(offre('B', 90, false)))).toBe(90);
    expect(prixDepart(res())).toBeNull();
  });
  it('classe les complètes d\'abord et marque la moins chère', () => {
    const c = classerOffres(res(offre('A', 120), offre('B', 90, false), offre('C', 110)));
    expect(c.map((o) => o.offre.compagnie.code)).toEqual(['C', 'A', 'B']);
    expect(c.map((o) => o.moinsChere)).toEqual([true, false, false]);
    expect(c[2].manquantes).toEqual([{ code: 'BDG', libelle: 'Bris de glace' }]);
  });
  it('calcule les dates en heure de Dakar', () => {
    expect(aujourdhui(new Date('2026-11-30T23:30:00Z'))).toBe('2026-11-30');
    expect(ajouterJours('2026-11-30', 1)).toBe('2026-12-01');
    expect(dateCourte('2026-12-01')).toBe('01/12/2026');
    expect(dateLongue('2026-12-01')).toBe('mardi 1 décembre');
    expect(dateAbregee('2027-07-08')).toBe('8 juil. 2027');
  });
  it('donne la date de fin comme le serveur (veille du même jour, n mois plus tard)', () => {
    expect(dateFin('2026-12-09', 12)).toBe('2027-12-08');
    expect(dateFin('2026-12-09', 1)).toBe('2027-01-08');
    expect(dateFin('2026-12-01', 3)).toBe('2027-02-28');
    expect(dateFin('2027-01-31', 1)).toBe('2027-02-27'); // 31 janv. + 1 mois = 28 févr., moins un jour
    expect(dateFin('2027-12-31', 2)).toBe('2028-02-28'); // année bissextile : 29 févr. - 1
  });
});

describe('moto (catégorie 5)', () => {
  const moto = { ...REPONSES_VIDES, brancheId: 1, categorie: 5, cylindree: '125', annee: '2021' };

  it('envoie engin et cylindrée ; puissance et énergie sans effet', () => {
    expect(vehiculeApi(moto)).toEqual({
      categorie: 5, energie: 'ESSENCE', puissanceFiscaleCv: 1, remorque: false, nombrePlaces: 2,
      valeurNeuve: 0, valeurDeclaree: 0, cylindreeCm3: 125, engin: 'MOTO', usage: 'PERSONNEL',
    });
  });

  it('propose les formules et garanties des motos', () => {
    expect(formulesPour(moto).map((f) => f.garanties.join('+'))).toEqual(['RC', 'RC+PJ', 'RC+PJ+IA']);
    expect(garantieProposee(moto, 'BDG')).toBe(false);
    expect(garantieProposee(moto, 'IA')).toBe(true);
    expect(garantieProposee({ categorie: 1 }, 'IA')).toBe(false);
    expect(nomFormule(['PJ', 'RC'])).toBe('Étendu');
    expect(nomFormule(['RC', 'PJ', 'IA'])).toBe('Confort');
  });
});
