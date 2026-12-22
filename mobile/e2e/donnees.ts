/**
 * Faux backend des tests de responsivité. Les textes sont volontairement longs (noms de compagnies,
 * libellés de garanties, adresses) : ce sont eux qui cassent la mise en page sur les petits écrans.
 */

const iso = (decalageJours: number) => {
  const d = new Date();
  d.setDate(d.getDate() + decalageJours);
  return d.toISOString().slice(0, 10);
};
const page = (contenu: unknown[]) => ({ page: 0, taille: 100, totalElements: contenu.length, totalPages: 1, contenu });

const COMPAGNIES = [
  { code: 'AXA', nom: 'AXA Sénégal', telephone: '+221338891000' },
  { code: 'ALLIANZ', nom: 'Allianz Sénégal', telephone: '+221338494400' },
  { code: 'NSIA', nom: 'NSIA Assurances Sénégal', telephone: '+221338891010' },
];
const GARANTIES = [
  { code: 'RC', libelle: 'Responsabilité civile', obligatoire: true },
  { code: 'PJ', libelle: 'Défense et recours', obligatoire: false },
  { code: 'IA', libelle: 'Individuelle accident', obligatoire: false },
  { code: 'BDG', libelle: 'Bris de glace', obligatoire: false },
  { code: 'VOL', libelle: 'Vol', obligatoire: false },
  { code: 'INC', libelle: 'Incendie', obligatoire: false },
];
const libelle = (code: string) => GARANTIES.find((g) => g.code === code)?.libelle ?? code;
const ligne = (code: string, montant: number) => ({ garantie: { code, libelle: libelle(code) }, statut: 'ACCORDEE', montant });
const LIGNES = [ligne('RC', 78812), ligne('PJ', 4800), ligne('BDG', 25000)];

const VEHICULE = {
  categorie: 1, energie: 'DIESEL', puissanceFiscaleCv: 12, remorque: false, nombrePlaces: 5,
  valeurNeuve: 15_000_000, valeurDeclaree: 10_000_000, immatriculation: 'DK-5678-KL', annee: 2020,
};

const VEHICULE_MOTO = {
  ...VEHICULE, categorie: 5, energie: 'ESSENCE', puissanceFiscaleCv: 1, nombrePlaces: 2, valeurNeuve: 0, valeurDeclaree: 0,
  engin: 'MOTO', cylindreeCm3: 125, usage: 'PERSONNEL',
};

export const JETONS = { accessToken: 'acces', typeJeton: 'Bearer', expireDans: 900, refreshToken: 'r'.repeat(40), refreshExpireDans: 604800 };
const MOI = { id: '00000000-0000-4000-8000-000000000001', telephone: '+221774120815', prenom: 'Mame Diarra', nom: 'Ndiaye Diop', profils: ['CLIENT'], permissions: [] };

const devis = (c: Record<string, unknown> = {}) => ({
  id: 'devis-1', statut: 'VALIDE', compagnie: COMPAGNIES[0], vehicule: VEHICULE, lignes: LIGNES,
  dureeMois: 12, dureeJours: 0, dateDebut: iso(1), dateFin: iso(365), primeNette: 108612, frais: [{ code: 'ACC', libelle: 'Accessoires', montant: 3000 }],
  totalFrais: 3000, primeTtc: 136547, fraisOperation: { taux: 5, montant: 6827 }, totalAPayer: 142009,
  remise: { code: 'BIENVENUE-TABASKI', pourcentage: 20, montant: 1365 },
  valideJusquA: new Date(Date.now() + 25 * 60_000).toISOString(),
  piecesRequises: ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO'], piecesDeposees: ['CARTE_GRISE_RECTO'],
  reseau: null, contratId: null, creeLe: new Date().toISOString(), ...c,
});
const contrat = (c: Record<string, unknown> = {}) => ({
  id: 'contrat-1', numero: 'W24-AUTO-2026-000413', statut: 'ACTIF', compagnie: COMPAGNIES[0], vehicule: VEHICULE, lignes: LIGNES,
  dateDebut: iso(-20), dateFin: iso(345), totalPaye: 143374, assure: { prenom: MOI.prenom, nom: MOI.nom, telephone: MOI.telephone },
  reseau: null, attestationDisponible: true, creeLe: new Date().toISOString(), paiement: { moyen: 'FREE_MONEY', payeLe: new Date().toISOString() }, ...c,
});
const objet = (c: Record<string, unknown> = {}) => ({
  id: 'objet-1', immatriculation: 'DK-5678-KL', marque: 'Mercedes-Benz', modele: 'Classe GLE Coupé', annee: 2020, puissanceFiscaleCv: 12,
  finVisiteTechnique: iso(19), vehicule: VEHICULE, carteGrise: true, creeLe: new Date().toISOString(),
  assurance: {
    contratId: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: COMPAGNIES[0], garanties: ['RC', 'PJ', 'BDG'],
    dateDebut: iso(-20), dateFin: iso(345), attestationDisponible: true,
  },
  ...c,
});
const sinistre = {
  id: 'sin-1', numero: 'SIN-2026-000027', statut: 'EN_COURS', type: 'BRIS_DE_GLACE', date: iso(-4), heure: '18:30', lieu: 'Rond-point Sahm, Dakar',
  contrat: { id: 'contrat-1', numero: 'W24-AUTO-2026-000413', compagnie: COMPAGNIES[0], immatriculation: 'DK-5678-KL' },
  assure: { prenom: MOI.prenom, nom: MOI.nom, telephone: MOI.telephone }, position: null, conducteur: null, tiers: null, blesses: false,
  constat: 'POLICE', temoins: [{ nom: 'Mamadou Lamine Diengue', telephone: '+221765691234' }], zones: ['AVANT'], circonstances: null, photos: [],
  declareLe: new Date().toISOString(),
  suivi: [{ statut: 'EN_COURS', message: "Un expert passera mardi entre 9 h et 12 h à l'adresse indiquée.", auteur: 'Awa Ndiaye', le: new Date().toISOString() }],
};

/** Calcul : quelques offres complètes et une incomplète (bris de glace refusé). */
function offres(corps: { garanties: string[]; dureeMois: number; dateDebut: string }) {
  const coef: Record<string, number> = { ALLIANZ: 1, AXA: 1.1, NSIA: 1.2 };
  return {
    calculeLe: new Date().toISOString(), dateDebut: corps.dateDebut, dureeMois: corps.dureeMois, dureeJours: 0, dateFin: corps.dateDebut, devise: 'XOF',
    offres: COMPAGNIES.map((c) => {
      const lignes = corps.garanties.map((g) => (c.code === 'NSIA' && g === 'BDG'
        ? { garantie: { code: g, libelle: libelle(g) }, statut: 'NON_ACCORDEE' }
        : ligne(g, Math.round(9000 * corps.dureeMois * coef[c.code]))));
      const total = lignes.reduce((t, l) => t + ('montant' in l ? l.montant : 0), 0);
      return { compagnie: c, lignes, totalPrimeGaranties: total, frais: [], totalFrais: 0, totalPrime: total, complete: lignes.every((l) => l.statut === 'ACCORDEE') };
    }),
  };
}

type Reponse = { status?: number; corps: unknown };
/** « MÉTHODE /chemin » → réponse. Le chemin est celui de l'API (sans le préfixe /api). */
export const ROUTES: Record<string, (corps: unknown) => Reponse> = {
  'POST /auth/refresh': () => ({ corps: JETONS }),
  'GET /me': () => ({ corps: MOI }),
  'GET /application/configuration': () => ({ corps: { fonctionnalites: {}, miseAJour: { etat: 'A_JOUR' } } }),
  'GET /simulations/auto/prix-minimum': () => ({
    corps: { categorie: 1, dureeMois: 12, devise: 'XOF', prix: [{ puissanceFiscaleCv: 2, montant: 31250 }, { puissanceFiscaleCv: 5, montant: 41250 }, { puissanceFiscaleCv: 8, montant: 152800 }] },
  }),
  'GET /simulations/auto/categories': () => ({ corps: [
    { numero: 1, categorie: 'CAT1', titre: 'Automobile', sousTitre: 'Particulier, tourisme, professionnel', libelle: 'Véhicules particuliers et de Tourisme', disponible: true },
    { numero: 2, categorie: 'CAT2', titre: 'Transport (privé) de marchandises', sousTitre: 'Camionnettes et camions', libelle: 'Transport privé de marchandises', disponible: false },
    { numero: 3, categorie: 'CAT3', titre: 'Transport (public) de marchandises', sousTitre: 'Camions de transport', libelle: 'Transport public de marchandises', disponible: false },
    { numero: 4, categorie: 'CAT4', titre: 'Transport (public) de voyageurs', sousTitre: 'Bus, cars, taxis', libelle: 'Transport public de voyageurs', disponible: false },
    { numero: 5, categorie: 'CAT5', titre: 'Moto (2, 3, 4 roues)', sousTitre: 'Motos, scooters, tricycles', libelle: 'Deux-roues et tricycles', disponible: true },
  ] }),
  'GET /assistance': () => ({ corps: { telephone: '+221338001020', whatsapp: '+221771234567', horaires: 'du lundi au samedi, de 8 h à 20 h' } }),
  'GET /me/codes-promo': () => ({ corps: [
    { code: 'BIENVENUE-TABASKI', libelle: 'Bienvenue Tabaski', pourcentage: 20, debut: iso(-5), fin: iso(25), statut: 'DISPONIBLE' },
    { code: 'PARR-7KD2QX', libelle: 'Parrainage Awa', pourcentage: 50, debut: iso(-40), fin: iso(50), statut: 'UTILISE', utiliseLe: '2026-11-20T10:00:00Z' },
  ] }),
  'GET /me/parrainage': () => ({ corps: { code: 'MAMEDI42', pourcentage: 50, validiteJours: 90, filleuls: [
    { prenom: 'Awa', initiale: 'N.', statut: 'RECOMPENSE', le: '2026-11-20T10:00:00Z' },
    { prenom: 'Moussa Abdoulaye', initiale: 'D.', statut: 'INSCRIT', le: '2026-11-28T18:42:00Z' },
  ] } }),
  'GET /me/appareils': () => ({ corps: [
    { id: 'app-1', appareil: 'Samsung Galaxy A15 · Android 14', connecteLe: '2026-11-02T08:00:00Z', derniereActivite: '2026-12-02T09:30:00Z', actuel: true },
    { id: 'app-2', appareil: 'Tecno Spark 20 Pro+ · Android 13', connecteLe: '2026-10-11T18:42:00Z', derniereActivite: '2026-11-28T18:42:00Z', actuel: false },
  ] }),
  'POST /evenements': () => ({ status: 204, corps: null }),
  'GET /branches': () => ({ corps: [{ id: 1, type: 'AUTO', libelle: 'Automobile' }] }),
  'GET /branches/1/garanties': () => ({ corps: GARANTIES }),
  'GET /compagnies': () => ({ corps: COMPAGNIES }),
  'POST /simulations/auto': (c) => ({ corps: offres(c as never) }),
  'GET /contrats': () => ({ corps: page([contrat(), contrat({ id: 'contrat-2', numero: 'W24-AUTO-2025-000118', statut: 'EXPIRE', compagnie: COMPAGNIES[2], dateDebut: iso(-400), dateFin: iso(-35) })]) }),
  'GET /contrats/contrat-1': () => ({ corps: contrat() }),
  'GET /souscriptions/devis': () => ({ corps: [devis({ statut: 'PAYE', contratId: 'contrat-1' }), devis({ id: 'devis-2', compagnie: COMPAGNIES[2] }), devis({ id: 'devis-3', valideJusquA: iso(-1) })] }),
  'GET /souscriptions/devis/devis-1': () => ({ corps: devis() }),
  'GET /souscriptions/devis/devis-moto': () => ({ corps: devis({ id: 'devis-moto', vehicule: VEHICULE_MOTO, lignes: [ligne('RC', 26000), ligne('PJ', 4800)] }) }),
  'GET /moyens-paiement': () => ({ corps: ['WAVE', 'ORANGE_MONEY', 'FREE_MONEY', 'CARTE'] }),
  // Attente depuis 3 minutes : l'écran affiche l'aide « Pas reçu la demande ? ».
  'GET /paiements/paie-2': () => ({
    corps: { id: 'paie-2', devisId: 'devis-1', statut: 'EN_ATTENTE_CONFIRMATION', moyen: 'ORANGE_MONEY', montant: 143374, telephonePaiement: MOI.telephone, urlPaiement: null, contratId: null, simulateur: true, creeLe: new Date(Date.now() - 3 * 60_000).toISOString(), confirmeLe: null },
  }),
  'GET /paiements/paie-1': () => ({
    corps: { id: 'paie-1', devisId: 'devis-1', statut: 'EN_ATTENTE_CONFIRMATION', moyen: 'ORANGE_MONEY', montant: 143374, telephonePaiement: MOI.telephone, urlPaiement: null, contratId: null, simulateur: true, creeLe: new Date().toISOString(), confirmeLe: null },
  }),
  'GET /objets': () => ({ corps: [objet(), objet({ id: 'objet-2', immatriculation: 'TH-1290-AB', marque: 'Hyundai', modele: 'Accent', annee: 2016, finVisiteTechnique: iso(-3), vehicule: null, carteGrise: false, assurance: null })] }),
  'GET /objets/objet-1': () => ({ corps: objet() }),
  'GET /sinistres': () => ({ corps: { ...page([sinistre]), compteurs: { envoyees: 0, enCours: 1, clos: 0 } } }),
};

/** Réponses de simulation « voiture prête » pour ouvrir directement formules, offres et garanties. */
export const VOITURE = {
  brancheId: 1, categorie: 1, immatriculation: 'DK-5678-KL', annee: '2020', carburant: 'DIESEL', cv: 12,
  valeurNeuve: '15 000 000', valeurDeclaree: '10 000 000',
};

/** Carte grise lue (fictive) : la puissance est à vérifier. Les photos ne sont pas affichées sur cet écran. */
export const CARTE_GRISE_LUE = {
  recto: { uri: 'data:,' }, verso: { uri: 'data:,' },
  lue: {
    immatriculation: 'DK 5678 KL', titulaire: null, datePremiereMiseEnCirculation: '2020-03-14', genre: null, carrosserie: null, categorie: null,
    marque: 'Toyota', modele: 'Corolla', energie: 'DIESEL', puissanceCv: 12, cylindreeCm3: null, places: 5, engin: null, aVerifier: ['puissanceCv'],
  },
};

/** Moto 125 cm³ (catégorie 5) : écrans du parcours moto. */
export const MOTO = { ...VOITURE, categorie: 5, carburant: null, engin: 'MOTO', cylindree: '125', usage: 'PERSONNEL', valeurNeuve: '', valeurDeclaree: '' };
