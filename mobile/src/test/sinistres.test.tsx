import { render } from '@testing-library/react-native';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { CarteContratSinistre, DessinVoiture } from '../sinistres/composants';
import { ajouterJours, aujourdhui } from '../simulation/offres';
import { construireDemande, contratsDeclarables, dernierMessage, formaterHeure, libelleZones, saisieVide, verifierEtape, zonesTuiles } from '../sinistres/outils';
import { coordonnees, formaterAdresse } from '../sinistres/position';
import { CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

const jour = aujourdhui();
const page = (contenu: unknown[]) => ({ page: 0, taille: 100, totalElements: contenu.length, totalPages: 1, contenu });
const enCours = (c: Record<string, unknown> = {}) => contrat({ dateDebut: ajouterJours(jour, -20), dateFin: ajouterJours(jour, 345), ...c });
const declaration = {
  id: 'sin-1', numero: 'SIN-2026-000027', statut: 'EN_COURS', type: 'ACCIDENT', date: '2026-11-28', heure: '18:30', lieu: 'Dakar',
  contrat: { id: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: { code: 'AXA', nom: 'AXA Sénégal' }, immatriculation: 'DK-482-BC' },
  assure: { prenom: 'Karim', nom: 'Sy', telephone: '+221774120815' }, position: null,
  conducteur: null, tiers: null, blesses: false, constat: 'AMIABLE', temoins: [], zones: [], circonstances: null, photos: [], declareLe: '2026-11-28T19:00:00Z',
  suivi: [{ statut: 'EN_COURS', message: 'Un expert passera mardi.', auteur: 'Awa Ndiaye', le: '2026-11-29T09:12:00Z' }],
};
const pageSinistres = (contenu: unknown[]) => ({ ...page(contenu), compteurs: { envoyees: 0, enCours: 1, clos: 0 } });

describe('outils', () => {
  const periode = { debut: ajouterJours(jour, -20), fin: ajouterJours(jour, 345) };
  const jj = (iso: string) => iso.split('-').reverse().join('/');

  it("écrit l'heure et retient les contrats déclarables", () => {
    expect(formaterHeure('1830')).toBe('18:30');
    expect(formaterHeure('9')).toBe('9');
    expect(libelleZones(['AVANT', 'DROITE'])).toBe('Avant, côté droit');
    expect(libelleZones([])).toBe('Non précisé');
    const liste = [
      enCours(), enCours({ id: 'futur', dateDebut: ajouterJours(jour, 3) }), enCours({ id: 'attente', statut: 'EN_ATTENTE_PAIEMENT' }),
      enCours({ id: 'fini', statut: 'EXPIRE', dateDebut: ajouterJours(jour, -400), dateFin: ajouterJours(jour, -10) }),
      enCours({ id: 'vieux', statut: 'EXPIRE', dateDebut: ajouterJours(jour, -400), dateFin: ajouterJours(jour, -60) }),
    ];
    expect(contratsDeclarables(liste as never, jour).map((c) => c.id)).toEqual(['contrat-1', 'fini']);
  });

  it("écrit l'adresse trouvée par le téléphone et le dernier message", () => {
    const vide = { name: null, street: null, streetNumber: null, district: null, city: null, subregion: null, region: null };
    expect(formaterAdresse({ ...vide, street: 'Avenue Blaise Diagne', streetNumber: '12', district: 'Médina', city: 'Dakar' })).toBe('12 Avenue Blaise Diagne, Médina, Dakar');
    expect(formaterAdresse({ ...vide, name: 'Dakar', city: 'Dakar', region: 'Dakar' })).toBe('Dakar');
    expect(coordonnees({ latitude: 14.692812, longitude: -17.446721 })).toBe('Position GPS 14.69281, -17.44672');
    expect(dernierMessage({ suivi: [] })).toBeNull();
    expect(dernierMessage(declaration as never)).toBe('Un expert passera mardi.');
  });

  it('vérifie chaque étape', () => {
    const vide = saisieVide(jj(jour));
    expect(Object.keys(verifierEtape(1, vide, jour, periode))).toEqual(['type', 'heure', 'lieu']);
    const futur = { ...vide, type: 'VOL' as const, heure: '08:15', lieu: 'Thiès', date: jj(ajouterJours(jour, 1)) };
    expect(verifierEtape(1, futur, jour, periode).date).toMatch(/futur/);
    expect(verifierEtape(1, { ...futur, date: jj(ajouterJours(jour, -30)) }, jour, periode).date).toMatch(/ne couvrait pas/);
    expect(verifierEtape(1, { ...futur, date: jj(jour) }, jour, periode)).toEqual({});

    expect(Object.keys(verifierEtape(2, vide, jour, periode))).toEqual(['autreVehicule', 'blesses', 'constat']);
    const autre = { ...vide, autreConducteur: true, autreVehicule: true, blesses: false, constat: 'POLICE' as const, tiersImmatriculation: '-', temoins: [{ nom: ' ', telephone: '' }] };
    expect(Object.keys(verifierEtape(2, autre, jour, periode))).toEqual(['conducteurNom', 'conducteurTelephone', 'tiersImmatriculation', 'temoins']);
  });

  it('construit la demande sans les champs vides', () => {
    const s = {
      ...saisieVide('28/11/2026'), type: 'ACCIDENT' as const, heure: '18:30', lieu: ' Sahm ', autreVehicule: true, tiersImmatriculation: 'dk 1290-ab',
      blesses: false, constat: 'AMIABLE' as const, zones: ['AVANT' as const], circonstances: '  ', temoins: [{ nom: 'Awa', telephone: '' }],
    };
    expect(construireDemande(s)).toEqual({
      type: 'ACCIDENT', date: '2026-11-28', heure: '18:30', lieu: 'Sahm', position: null, conducteur: null,
      tiers: { immatriculation: 'DK 1290-AB', assureur: undefined, conducteur: undefined, telephone: undefined },
      blesses: false, constat: 'AMIABLE', temoins: [{ nom: 'Awa', telephone: undefined }], zones: ['AVANT'], circonstances: null,
    });
  });
});

it('propose le véhicule à choisir quand il y a plusieurs contrats', async () => {
  const deux = [enCours(), enCours({ id: 'contrat-2', vehicule: { ...enCours().vehicule, immatriculation: 'TH-129-AB' } })];
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats': () => json(page(deux)), 'GET /sinistres': () => json(pageSinistres([])) });
  await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('declarer'));
  expect(screen.getByText('Pour quel véhicule ?')).toBeTruthy();
  expect(screen.getByTestId('choisir-TH-129-AB')).toBeTruthy();
});

it("sans contrat en cours, explique pourquoi on ne peut pas déclarer", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats': () => json(page([])), 'GET /sinistres': () => json(pageSinistres([])) });
  await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  expect(await screen.findByText(/Aucun contrat en cours/)).toBeTruthy();
  expect(screen.queryByTestId('declarer')).toBeNull();
});

it("montre l'appel à l'assureur et les déclarations, puis ouvre la déclaration du seul contrat", async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /contrats': () => json(page([enCours()])), 'GET /sinistres': () => json(pageSinistres([declaration])),
    'GET /compagnies': () => json([{ code: 'AXA', nom: 'AXA Sénégal', telephone: '+221338000000' }]),
    'GET /contrats/contrat-1': () => json(enCours()),
  });
  const r = await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Un accident ? Un vol ?')).toBeTruthy();
  expect(await screen.findByLabelText('Appeler AXA, voiture DK-482-BC')).toBeTruthy();
  expect(screen.getByLabelText('Accident · Voiture · DK-482-BC')).toBeTruthy();
  expect(screen.getByLabelText('28/11/2026 · SIN-2026-000027')).toBeTruthy();
  expect(screen.getByText('En cours')).toBeTruthy();
  expect(screen.getByText('AXA : Un expert passera mardi.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('declarer'));
  await waitFor(() => expect(r.getPathname()).toBe('/sinistres/declarer'));
  expect(await screen.findByText("Que s'est-il passé ?")).toBeTruthy();
});

it("met la déclaration avant l'appel, un appel par assureur, et distingue la moto", async () => {
  const moto = enCours({ id: 'contrat-2', vehicule: { ...enCours().vehicule, immatriculation: 'DK-77-MT', categorie: 5 } });
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /contrats': () => json(page([enCours(), moto])),
    'GET /sinistres': () => json(pageSinistres([{ ...declaration, contrat: { ...declaration.contrat, id: 'contrat-2', immatriculation: 'DK-77-MT' } }])),
    'GET /compagnies': () => json([{ code: 'AXA', nom: 'AXA Sénégal', telephone: '+221338000000' }]),
  });
  await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  expect(await screen.findByLabelText('Appeler AXA, voiture DK-482-BC, moto DK-77-MT')).toBeTruthy();
  expect(screen.getAllByTestId(/^appeler-/)).toHaveLength(1);
  expect(screen.getByLabelText('Accident · Moto · DK-77-MT')).toBeTruthy();
  const ordre = screen.toJSON() ? JSON.stringify(screen.toJSON()) : '';
  expect(ordre.indexOf('"declarer"')).toBeLessThan(ordre.indexOf('"appeler-AXA"'));
  await fireEvent.press(screen.getByTestId('declarer'));
  expect(screen.getByLabelText('Moto DK-77-MT, AXA')).toBeTruthy();
  expect(screen.getByLabelText('Voiture DK-482-BC, AXA')).toBeTruthy();
});

describe('moto', () => {
  it('dessine une moto et retire les vitres', async () => {
    expect(zonesTuiles(false).map((z) => z.code)).toEqual(['VITRES', 'DESSOUS', 'INCONNUE']);
    expect(zonesTuiles(true).map((z) => [z.code, z.icone])).toEqual([['DESSOUS', 'moto'], ['INCONNUE', 'points']]);
    const moto = await render(<DessinVoiture zones={['AVANT', 'ARRIERE', 'GAUCHE', 'DROITE']} surChoix={() => {}} moto />);
    expect(moto.getByTestId('dessin-moto')).toBeTruthy();
    expect(moto.queryByTestId('dessin-voiture')).toBeNull();
    const voiture = await render(<DessinVoiture zones={[]} surChoix={() => {}} />);
    expect(voiture.getByTestId('dessin-voiture')).toBeTruthy();
    const carte = await render(<CarteContratSinistre contrat={contrat() as never} moto />);
    expect(carte.getByText(/la moto/)).toBeTruthy();
  });
});
