import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { aVerifier, reponsesLues, type CarteGriseLue } from '../simulation/carteGrise';
import { REPONSES_VIDES } from '../simulation/regles';
import { BRANCHES, COMPAGNIES, fauxServeur, json, rendreApp } from './outils';

jest.mock('expo-image-picker', () => ({
  CameraType: { back: 'back', front: 'front' },
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' }] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' }] })),
}));

// Le bouton photo ouvre directement l'appareil photo arrière, sans menu.
beforeEach(() => {
  jest.spyOn(Alert, 'alert');
  jest.mocked(ImagePicker.launchCameraAsync).mockClear();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockClear();
});

/** Carte fictive. */
const LUE: CarteGriseLue = {
  immatriculation: 'AA 123 BB', titulaire: 'NDIAYE MODOU', datePremiereMiseEnCirculation: '2019-06-01', genre: 'Voiture Particulière',
  carrosserie: null, categorie: null, marque: 'Hyundai', modele: 'Tucson', energie: 'DIESEL', puissanceCv: 9, cylindreeCm3: 2000, places: 7,
  engin: null, aVerifier: ['places', 'titulaire'],
};
const VOITURE = { ...REPONSES_VIDES, brancheId: 1, categorie: 1 };
const base = { 'GET /branches': () => json(BRANCHES), 'GET /compagnies': () => json(COMPAGNIES) };

const DEVANT = 'Prenez en photo le devant de votre carte grise';
const DOS = 'Retournez la carte et prenez le dos en photo';

async function photographierLesDeuxFaces() {
  // Écran 1 : le devant, avec « Remplir à la main ».
  expect(await screen.findByText(DEVANT)).toBeTruthy();
  expect(screen.getByTestId('saisir-main')).toBeTruthy();
  expect(screen.queryByTestId('face-recto')).toBeNull();
  await fireEvent.press(screen.getByTestId('photo-recto'));
  // Écran 2 : le dos ; « Devant : photo prise », « Remplir à la main » toujours là.
  expect(await screen.findByText(DOS)).toBeTruthy();
  expect(screen.queryByText(DEVANT)).toBeNull();
  expect(screen.getByTestId('saisir-main')).toBeTruthy();
  expect(screen.getByTestId('face-recto')).toHaveProp('accessibilityLabel', 'Devant : photo prise');
  await fireEvent.press(screen.getByTestId('photo-verso'));
}

it('lit le recto et le verso, puis ouvre le véhicule prérempli à vérifier', async () => {
  const { fetchFn, appels } = fauxServeur({ ...base, 'POST /simulations/carte-grise/lecture': () => json(LUE) });
  const r = await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await photographierLesDeuxFaces();
  // Appareil photo arrière ouvert directement pour chaque face, sans menu appareil / galerie.
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(ImagePicker.launchCameraAsync).toHaveBeenCalledTimes(2);
  expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ cameraType: 'back' }));

  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(appels.filter((a) => a.chemin === '/simulations/carte-grise/lecture')).toHaveLength(1);
  // Résumé à valider (V7) : ce qui a été lu, le champ douteux signalé, sans la valeur de la voiture.
  expect(await screen.findByText('Vérifiez votre voiture')).toBeTruthy();
  expect(screen.getByTestId('lu-puissance').props.accessibilityLabel).toBe('Puissance : 9 CV');
  expect(screen.getByTestId('lu-places').props.accessibilityLabel).toBe('Places : 7, à vérifier');
  expect(screen.queryByTestId('valeur-neuve')).toBeNull();
  // « Modifier » ouvre le formulaire complet, prérempli.
  await fireEvent.press(screen.getByTestId('modifier-lu'));
  expect(await screen.findByTestId('bandeau-carte-grise')).toHaveTextContent(/Vérifiez surtout : places\./);
  expect(screen.getByTestId('cv')).toHaveTextContent('9');
  expect(screen.getByTestId('places')).toHaveTextContent('7');
  expect(screen.getByTestId('annee').props.value).toBe('2019');
  expect(screen.getByTestId('marque').props.value).toBe('Hyundai Tucson');
});

it('lecture impossible : la saisie à la main, sans bandeau', async () => {
  const { fetchFn } = fauxServeur({ ...base, 'POST /simulations/carte-grise/lecture': () => json({ code: 'LECTURE_INDISPONIBLE', status: 503 }, 503) });
  const r = await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await photographierLesDeuxFaces();

  expect(await screen.findByText('Lecture impossible')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('remplir-main'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(screen.queryByTestId('bandeau-carte-grise')).toBeNull();
});

it('carte illisible : on peut reprendre les photos', async () => {
  const { fetchFn } = fauxServeur({ ...base, 'POST /simulations/carte-grise/lecture': () => json({ code: 'CARTE_GRISE_ILLISIBLE', status: 422 }, 422) });
  await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await photographierLesDeuxFaces();

  expect(await screen.findByText('Photo pas claire')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('reprendre'));
  expect(await screen.findByText(DEVANT)).toBeTruthy();
});

it('photo trop lourde (413) : message à part, pas « pas claire »', async () => {
  const { fetchFn } = fauxServeur({ ...base, 'POST /simulations/carte-grise/lecture': () => json({ code: 'FICHIER_TROP_VOLUMINEUX', status: 413 }, 413) });
  await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await photographierLesDeuxFaces();

  expect(await screen.findByText('Photo trop lourde')).toBeTruthy();
  expect(screen.queryByText('Photo pas claire')).toBeNull();
});

it('« Choisir dans la galerie » prend les deux faces dans la galerie, sans ouvrir l’appareil photo', async () => {
  const { fetchFn, appels } = fauxServeur({ ...base, 'POST /simulations/carte-grise/lecture': () => json(LUE) });
  const r = await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await fireEvent.press(await screen.findByTestId('galerie-recto'));
  expect(await screen.findByText(DOS)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('galerie-verso'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2);
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  expect(appels.filter((a) => a.chemin === '/simulations/carte-grise/lecture')).toHaveLength(1);
});

it('« Refaire » reprend la photo du devant', async () => {
  const { fetchFn } = fauxServeur(base);
  await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await fireEvent.press(await screen.findByTestId('photo-recto'));
  await fireEvent.press(await screen.findByTestId('face-recto-refaire'));
  expect(await screen.findByText(DEVANT)).toBeTruthy();
  expect(screen.queryByTestId('photo-verso')).toBeNull();
});

it('« Remplir à la main » depuis l’écran du dos ouvre le véhicule, sans lecture', async () => {
  const { fetchFn, appels } = fauxServeur(base);
  const r = await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await fireEvent.press(await screen.findByTestId('photo-recto'));
  await fireEvent.press(await screen.findByTestId('saisir-main'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(appels.some((a) => a.chemin.includes('carte-grise'))).toBe(false);
});

it('« Saisir à la main » ouvre le véhicule vide', async () => {
  const { fetchFn, appels } = fauxServeur(base);
  const r = await rendreApp(fetchFn, '/simulation/carte-grise', VOITURE);
  await fireEvent.press(await screen.findByTestId('saisir-main'));
  await waitFor(() => expect(r.getPathname()).toBe('/simulation/vehicule'));
  expect(appels.some((a) => a.chemin.includes('carte-grise'))).toBe(false);
});

describe('reponsesLues', () => {
  it('voiture : puissance, places, carburant, année, plaque et marque', () => {
    expect(reponsesLues(LUE, { categorie: 1 })).toEqual({
      immatriculation: 'AA 123 BB', annee: '2019', marque: 'Hyundai Tucson', places: 7, cv: 9, carburant: 'DIESEL', moteurHybride: null,
    });
  });

  it('moto : cylindrée et engin, pas la puissance', () => {
    const moto = { ...LUE, genre: 'Motocyclette', engin: 'MOTO' as const, cylindreeCm3: 125, puissanceCv: 2, marque: 'Yamaha', modele: null };
    expect(reponsesLues(moto, { categorie: 5 })).toEqual({ immatriculation: 'AA 123 BB', annee: '2019', marque: 'Yamaha', cylindree: '125', engin: 'MOTO' });
  });

  it('un champ non lu garde la saisie', () => {
    const vide: CarteGriseLue = { ...LUE, immatriculation: null, datePremiereMiseEnCirculation: null, marque: null, energie: null, puissanceCv: null, places: null };
    expect(reponsesLues(vide, { categorie: 1 })).toEqual({});
  });

  it('ne cite que les champs de l’écran', () => {
    expect(aVerifier(LUE, { categorie: 1 })).toBe('places');
    expect(aVerifier({ ...LUE, aVerifier: ['puissanceCv', 'cylindreeCm3'] }, { categorie: 5 })).toBe('cylindrée');
  });
});
