import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { etatAssurance, etatVisite, lireDate, reponsesDepuisObjet } from '../objets/outils';
import { ajouterJours, aujourdhui } from '../simulation/offres';
import { CONNECTE, json, fauxServeur, rendreApp, VEHICULE_DEVIS } from './outils';

const jour = aujourdhui();

function objet(changement: Record<string, unknown> = {}) {
  return {
    id: 'objet-1', immatriculation: 'DK-4821-BC', marque: 'Toyota', modele: 'Corolla', annee: 2019, puissanceFiscaleCv: 8,
    finVisiteTechnique: ajouterJours(jour, 19), vehicule: VEHICULE_DEVIS, carteGrise: true, creeLe: '2026-11-30T10:05:00Z',
    assurance: {
      contratId: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: { code: 'ALLIANZ', nom: 'Allianz Sénégal' }, garanties: ['RC', 'VOL', 'BDG'],
      dateDebut: ajouterJours(jour, -10), dateFin: ajouterJours(jour, 355), attestationDisponible: true,
    },
    ...changement,
  };
}
const aLaMain = objet({
  id: 'objet-2', immatriculation: 'TH-1290-AB', marque: 'Hyundai', modele: 'Accent', annee: 2016, puissanceFiscaleCv: 6,
  finVisiteTechnique: ajouterJours(jour, -3), vehicule: null, carteGrise: false, assurance: null,
});

describe('états', () => {
  it("signale l'assurance et la visite technique", () => {
    expect(etatAssurance(objet(), jour)).toMatchObject({ ton: 'vert', aAssurer: false });
    expect(etatAssurance({ assurance: null }, jour)).toEqual({ ton: 'rouge', libelle: 'Pas assuré', aAssurer: true });
    const fin = objet().assurance;
    expect(etatAssurance({ assurance: { ...fin, dateFin: ajouterJours(jour, 11) } }, jour)).toMatchObject({ ton: 'jaune', aAssurer: true });
    expect(etatVisite(null, jour)).toBeNull();
    expect(etatVisite(ajouterJours(jour, -1), jour)?.libelle).toBe('Visite technique dépassée');
    expect(etatVisite(ajouterJours(jour, 20), jour)?.detail).toMatch(/\(dans 20 jours\)$/);
    expect(etatVisite(ajouterJours(jour, 90), jour)?.ton).toBe('vert');
  });

  it('lit une date JJ/MM/AAAA', () => {
    expect(lireDate('15/03/2027')).toBe('2027-03-15');
    expect(lireDate('31/02/2027')).toBeNull();
    expect(lireDate('2027-03-15')).toBeNull();
  });

  it('préremplit la simulation', () => {
    expect(reponsesDepuisObjet(objet() as never)).toMatchObject({ categorie: 1, carburant: 'ESSENCE', immatriculation: 'DK-4821-BC', annee: '2019', cv: 8 });
    expect(reponsesDepuisObjet(aLaMain as never)).toEqual({ brancheId: 1, categorie: 1, immatriculation: 'TH-1290-AB', annee: '2016', cv: 6 });
  });
});

it("liste les véhicules, filtre par plaque, et « Assurer ce véhicule » préremplit la simulation", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /objets': () => json([objet(), aLaMain]) });
  const r = await rendreApp(fetchFn, '/objets', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Véhicules · 2')).toBeTruthy();
  expect(screen.getByText('Toyota Corolla · 2019')).toBeTruthy();
  expect(screen.getByText('Pas assuré')).toBeTruthy();
  expect(screen.getByText('Visite technique dépassée')).toBeTruthy();
  expect(screen.queryByTestId('assurer-DK-4821-BC')).toBeNull();

  await fireEvent.changeText(screen.getByTestId('recherche'), 'th 1290');
  expect(screen.queryByTestId('objet-DK-4821-BC')).toBeNull();
  await fireEvent.press(screen.getByTestId('assurer-TH-1290-AB'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(screen.getByTestId('immatriculation').props.value).toBe('TH 1290 AB');
});

it("montre la fiche d'un véhicule assuré et ouvre l'attestation", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /objets/objet-1': () => json(objet()) });
  const r = await rendreApp(fetchFn, '/objets/objet-1', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Assuré')).toBeTruthy();
  expect(screen.getByText(/^Allianz Confort · jusqu'au /)).toBeTruthy();
  expect(screen.getByText('Particulier')).toBeTruthy();
  expect(screen.getByText('6 000 000 F')).toBeTruthy();
  expect(screen.getByText('Ajoutée')).toBeTruthy();
  expect(screen.getByText('RENOUVELER')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('voir-attestation'));
  await waitFor(() => expect(r.getPathname()).toBe('/contrats/contrat-1/attestation'));
});

it('ajoute un véhicule à la main', async () => {
  const { fetchFn, appels } = fauxServeur({
    ...CONNECTE, 'GET /objets': () => json([]), 'POST /objets': () => json(aLaMain, 201),
  });
  const r = await rendreApp(fetchFn, '/objets', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('ajouter'));
  await waitFor(() => expect(r.getPathname()).toBe('/objets/ajout'));

  await fireEvent.press(screen.getByTestId('enregistrer'));
  expect(await screen.findByText('Écrivez la plaque comme ceci : DK 1234 AB')).toBeTruthy();
  expect(appels.some((a) => a.chemin === '/objets' && a.methode === 'POST')).toBe(false);

  await fireEvent.changeText(screen.getByTestId('champ-immatriculation'), 'th-1290-ab');
  expect(screen.getByTestId('champ-immatriculation').props.value).toBe('TH 1290 AB');
  await fireEvent.changeText(screen.getByTestId('champ-marque'), 'Hyundai');
  await fireEvent.changeText(screen.getByTestId('champ-annee'), '2016');
  await fireEvent.changeText(screen.getByTestId('champ-cv'), '6');
  await fireEvent.changeText(screen.getByTestId('champ-visite'), '15032027');
  expect(screen.getByTestId('champ-visite').props.value).toBe('15/03/2027');
  await fireEvent.press(screen.getByTestId('enregistrer'));
  await waitFor(() => expect(r.getPathname()).toBe('/objets'));
  expect(appels.find((a) => a.chemin === '/objets' && a.methode === 'POST')?.corps).toEqual({
    immatriculation: 'TH 1290 AB', marque: 'Hyundai', modele: null, annee: 2016, puissanceFiscaleCv: 6, finVisiteTechnique: '2027-03-15',
  });
});

it('sans plaque : enregistre le numéro de châssis', async () => {
  const { fetchFn, appels } = fauxServeur({ ...CONNECTE, 'POST /objets': () => json(aLaMain, 201), 'GET /objets': () => json([]) });
  await rendreApp(fetchFn, '/objets/ajout', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('identifiant-chassis'));
  expect(screen.getByLabelText('N° de châssis')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('champ-immatriculation'), 'vf1rfb00x1234567');
  await fireEvent.changeText(screen.getByTestId('champ-annee'), '2016');
  await fireEvent.changeText(screen.getByTestId('champ-cv'), '6');
  await fireEvent.press(screen.getByTestId('enregistrer'));
  expect(await screen.findByText(/a 17 caractères \(16 saisis\)/)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('champ-immatriculation'), 'vf1rfb00x12345678');
  await fireEvent.press(screen.getByTestId('enregistrer'));
  await waitFor(() => expect(appels.find((a) => a.chemin === '/objets' && a.methode === 'POST')?.corps).toMatchObject({ immatriculation: 'VF1RFB00X12345678' }));
});

it('signale une plaque déjà enregistrée', async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE,
    'POST /objets': () => json({ status: 409, code: 'VALEUR_DEJA_UTILISEE', title: 'Valeur déjà utilisée', detail: 'Ce véhicule est déjà dans vos objets.',
      erreurs: [{ champ: 'immatriculation', message: 'déjà enregistrée' }] }, 409),
  });
  await rendreApp(fetchFn, '/objets/ajout', undefined, 'r'.repeat(40));
  await fireEvent.changeText(await screen.findByTestId('champ-immatriculation'), 'DK-4821-BC');
  await fireEvent.changeText(screen.getByTestId('champ-annee'), '2019');
  await fireEvent.changeText(screen.getByTestId('champ-cv'), '8');
  await fireEvent.press(screen.getByTestId('enregistrer'));
  expect(await screen.findByText('Ce véhicule est déjà dans vos objets')).toBeTruthy();
});
