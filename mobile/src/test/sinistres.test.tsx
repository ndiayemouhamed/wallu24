import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { ajouterJours, aujourdhui } from '../simulation/offres';
import { construireDemande, contratsDeclarables, formaterHeure, libelleZones, saisieVide, verifierEtape } from '../sinistres/outils';
import { CONNECTE, contrat, fauxServeur, json, rendreApp } from './outils';

const jour = aujourdhui();
const page = (contenu: unknown[]) => ({ page: 0, taille: 100, totalElements: contenu.length, totalPages: 1, contenu });
const enCours = (c: Record<string, unknown> = {}) => contrat({ dateDebut: ajouterJours(jour, -20), dateFin: ajouterJours(jour, 345), ...c });
const declaration = {
  id: 'sin-1', numero: 'SIN-2026-000027', statut: 'ENVOYEE', type: 'ACCIDENT', date: '2026-11-28', heure: '18:30', lieu: 'Dakar',
  contrat: { id: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: { code: 'AXA', nom: 'AXA Sénégal' }, immatriculation: 'DK-4821-BC' },
  conducteur: null, tiers: null, blesses: false, constat: 'AMIABLE', temoins: [], zones: [], circonstances: null, photos: 0, declareLe: '2026-11-28T19:00:00Z',
};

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
      type: 'ACCIDENT', date: '2026-11-28', heure: '18:30', lieu: 'Sahm', conducteur: null,
      tiers: { immatriculation: 'DK 1290-AB', assureur: undefined, conducteur: undefined, telephone: undefined },
      blesses: false, constat: 'AMIABLE', temoins: [{ nom: 'Awa', telephone: undefined }], zones: ['AVANT'], circonstances: null,
    });
  });
});

it('propose le véhicule à choisir quand il y a plusieurs contrats', async () => {
  const deux = [enCours(), enCours({ id: 'contrat-2', vehicule: { ...enCours().vehicule, immatriculation: 'TH-1290-AB' } })];
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats': () => json(page(deux)), 'GET /sinistres': () => json([]) });
  await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  await fireEvent.press(await screen.findByTestId('declarer'));
  expect(screen.getByText('Pour quel véhicule ?')).toBeTruthy();
  expect(screen.getByTestId('choisir-TH-1290-AB')).toBeTruthy();
});

it("sans contrat en cours, explique pourquoi on ne peut pas déclarer", async () => {
  const { fetchFn } = fauxServeur({ ...CONNECTE, 'GET /contrats': () => json(page([])), 'GET /sinistres': () => json([]) });
  await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  expect(await screen.findByText(/Aucun contrat en cours/)).toBeTruthy();
  expect(screen.queryByTestId('declarer')).toBeNull();
});

it("montre l'appel à l'assureur et les déclarations, puis ouvre la déclaration du seul contrat", async () => {
  const { fetchFn } = fauxServeur({
    ...CONNECTE, 'GET /contrats': () => json(page([enCours()])), 'GET /sinistres': () => json([declaration]),
    'GET /compagnies': () => json([{ code: 'AXA', nom: 'AXA Sénégal', telephone: '+221338000000' }]),
    'GET /contrats/contrat-1': () => json(enCours()),
  });
  const r = await rendreApp(fetchFn, '/sinistres', undefined, 'r'.repeat(40));
  expect(await screen.findByText('Un accident ? Un vol ?')).toBeTruthy();
  expect(await screen.findByLabelText('Appeler AXA, DK-4821-BC')).toBeTruthy();
  expect(screen.getByText('Accident · DK-4821-BC')).toBeTruthy();
  expect(screen.getByText('28/11/2026 · SIN-2026-000027')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('declarer'));
  await waitFor(() => expect(r.getPathname()).toBe('/sinistres/declarer'));
  expect(await screen.findByText("Que s'est-il passé ?")).toBeTruthy();
});
