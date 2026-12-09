import { renderRouter } from 'expo-router/testing-library';
import { Stack } from 'expo-router';
import { creerApi } from '../api/client';
import { coffreMemoire } from '../session/coffre';
import { FournisseurSession } from '../session/ContexteSession';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSimulation } from '../simulation/ContexteSimulation';
import Accueil from '../app/index';
import Bientot from '../app/bientot';
import ChoixBranche from '../app/simulation/branche';
import ChoixCategorie from '../app/simulation/categorie';
import Vehicule from '../app/simulation/vehicule';
import CarteGrise from '../app/simulation/carte-grise';
import Formules from '../app/simulation/formules';
import Offres from '../app/simulation/offres';
import AucuneOffre from '../app/simulation/aucune-offre';
import ChoixGaranties from '../app/simulation/garanties';
import Valeur from '../app/simulation/valeur';
import { REPONSES_VIDES, type Reponses } from '../simulation/regles';
import { decouperDuree, finDuree } from '../simulation/offres';
import { memoireTest, type Memoire } from '../application/stockage';
import Inscription from '../app/compte/inscription';
import CodeRecu from '../app/compte/code';
import CodeSecret from '../app/compte/code-secret';
import Connexion from '../app/compte/connexion';
import Parametres from '../app/compte/index';
import Parrainage from '../app/compte/parrainage';
import CodePromo from '../app/compte/code-promo';
import ServiceClient from '../app/compte/service-client';
import Faq from '../app/compte/faq';
import ModifierCode from '../app/compte/modifier-code';
import Appareils from '../app/compte/appareils';
import Deconnexion from '../app/compte/deconnexion';
import Supprimer from '../app/compte/supprimer';
import Biometrie from '../app/compte/biometrie';
import Conditions from '../app/compte/conditions';
import Confidentialite from '../app/compte/confidentialite';
import NouveauDevis from '../app/souscription/nouveau';
import DetailDevis from '../app/souscription/devis/[id]';
import Pieces from '../app/souscription/pieces/[id]';
import PaiementDevis from '../app/souscription/paiement/[id]';
import AttentePaiement from '../app/souscription/attente/[id]';
import MesContrats from '../app/contrats/index';
import DetailContrat from '../app/contrats/[id]/index';
import Attestation from '../app/contrats/[id]/attestation';
import MesSimulations from '../app/simulations';
import MesObjets from '../app/objets/index';
import FicheObjet from '../app/objets/[id]';
import AjoutObjet from '../app/objets/ajout';
import Sinistres from '../app/sinistres/index';
import DeclarerSinistre from '../app/sinistres/declarer';
import SinistreEnvoye from '../app/sinistres/envoye';

export const json = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json', ...entetes } });

type Route = (r: Request) => Response | Promise<Response>;
/** Faux backend : « GET /branches » → réponse ; enregistre les appels. */
export function fauxServeur(routes: Record<string, Route>) {
  const appels: { methode: string; chemin: string; corps?: unknown; entetes: Headers }[] = [];
  const fetchFn = (async (entree: RequestInfo | URL, init?: RequestInit) => {
    const r = entree instanceof Request ? entree : new Request(entree, init);
    const chemin = new URL(r.url).pathname;
    appels.push({ methode: r.method, chemin, entetes: r.headers, corps: r.method === 'GET' ? undefined : await r.clone().json().catch(() => undefined) });
    const g = routes[`${r.method} ${chemin}`];
    return g ? g(r) : json({ status: 404, code: 'RESSOURCE_INTROUVABLE' }, 404);
  }) as typeof fetch;
  return { fetchFn, appels };
}

export const BRANCHES = [{ id: 1, type: 'AUTO', libelle: 'Automobile' }];
export const COMPAGNIES = [{ code: 'AXA', nom: 'AXA Sénégal' }, { code: 'NSIA', nom: 'NSIA Sénégal' }];

/**
 * @param refresh refresh token déjà enregistré : la session s'ouvre au démarrage (client connecté).
 * @param memoire brouillon de simulation gardé sur le téléphone (vide par défaut).
 */
export function rendreApp(fetchFn: typeof fetch, initialUrl = '/', initial: Reponses = REPONSES_VIDES, refresh: string | null = null, memoire: Memoire = memoireTest()) {
  const api = creerApi('http://test', (r) => fetchFn(r), coffreMemoire(refresh));
  function Disposition() {
    return (
      <FournisseurApi api={api}>
        <FournisseurSession>
        <FournisseurSimulation initial={initial} memoire={memoire}>
          <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
        </FournisseurSimulation>
        </FournisseurSession>
      </FournisseurApi>
    );
  }
  return renderRouter({
    _layout: Disposition, index: Accueil, bientot: Bientot,
    'simulation/branche': ChoixBranche, 'simulation/categorie': ChoixCategorie, 'simulation/carte-grise': CarteGrise, 'simulation/vehicule': Vehicule, 'simulation/formules': Formules,
    'compte/inscription': Inscription, 'compte/code': CodeRecu, 'compte/code-secret': CodeSecret, 'compte/connexion': Connexion, 'compte/index': Parametres,
    'compte/parrainage': Parrainage, 'compte/code-promo': CodePromo, 'compte/service-client': ServiceClient, 'compte/faq': Faq,
    'compte/modifier-code': ModifierCode, 'compte/appareils': Appareils, 'compte/deconnexion': Deconnexion, 'compte/supprimer': Supprimer,
    'compte/biometrie': Biometrie, 'compte/conditions': Conditions, 'compte/confidentialite': Confidentialite,
    'simulation/offres': Offres, 'simulation/aucune-offre': AucuneOffre, 'simulation/garanties': ChoixGaranties, 'simulation/valeur': Valeur,
    'souscription/nouveau': NouveauDevis, 'souscription/devis/[id]': DetailDevis, 'souscription/pieces/[id]': Pieces,
    'souscription/paiement/[id]': PaiementDevis, 'souscription/attente/[id]': AttentePaiement,
    contrats: MesContrats, 'contrats/[id]/index': DetailContrat, 'contrats/[id]/attestation': Attestation, simulations: MesSimulations,
    'objets/index': MesObjets, 'objets/[id]': FicheObjet, 'objets/ajout': AjoutObjet,
    'sinistres/index': Sinistres, 'sinistres/declarer': DeclarerSinistre, 'sinistres/envoye': SinistreEnvoye,
  }, { initialUrl });
}

/** Réponses d'une voiture prête à être tarifée (étape 1 remplie). */
export const VOITURE: Reponses = {
  ...REPONSES_VIDES, brancheId: 1, categorie: 1, annee: '2018', carburant: 'ESSENCE', cv: 8,
  valeurNeuve: '8\u202f000\u202f000', valeurDeclaree: '6\u202f000\u202f000',
};

const LIB: Record<string, string> = { RC: 'Responsabilité civile', VOL: 'Vol', BDG: 'Bris de glace', INC: 'Incendie', PJ: 'Défense et recours', IA: 'Individuelle accident' };
/**
 * Faux calcul : prime = 1 000 F par garantie et par mois × coefficient de la compagnie ;
 * NSIA n'accorde pas le bris de glace (offre incomplète). Avec `dateFin`, les jours au-delà des
 * mois entiers comptent 12 000 / 365 F chacun (prorata des jours).
 */
export function fauxCalcul(r: Request): Promise<Response> {
  return r.clone().json().then((corps: { garanties: string[]; dureeMois: number; dateDebut: string; dateFin?: string }) => {
    const { mois, jours } = corps.dateFin ? decouperDuree(corps.dateDebut, corps.dateFin) : { mois: corps.dureeMois, jours: 0 };
    const q = { ...corps, dureeMois: mois + (jours * 12) / 365 };
    const coef: Record<string, number> = { ALLIANZ: 1, AXA: 1.1, NSIA: 1.2 };
    const offres = Object.entries(coef).map(([code, k]) => {
      const lignes = q.garanties.map((g) => (code === 'NSIA' && g === 'BDG'
        ? { garantie: { code: g, libelle: LIB[g] }, statut: 'NON_ACCORDEE' }
        : { garantie: { code: g, libelle: LIB[g] }, statut: 'ACCORDEE', montant: Math.round(1000 * q.dureeMois * k) }));
      const total = lignes.reduce((t, l) => t + (l.montant ?? 0), 0);
      return { compagnie: { code, nom: code === 'ALLIANZ' ? 'Allianz' : code }, lignes, totalPrimeGaranties: total, frais: [], totalFrais: 0, totalPrime: total, complete: lignes.every((l) => l.statut === 'ACCORDEE') };
    });
    return json({ calculeLe: '2026-11-30T10:00:00Z', dateDebut: q.dateDebut, dureeMois: mois, dureeJours: jours,
      dateFin: finDuree(q.dateDebut, mois, jours), devise: 'XOF', offres });
  });
}

export const JETONS = { accessToken: 'acces', typeJeton: 'Bearer', expireDans: 900, refreshToken: 'r'.repeat(40), refreshExpireDans: 604800 };
export const MOI_CLIENT = { id: '00000000-0000-4000-8000-000000000001', telephone: '+221774120815', prenom: 'Karim', nom: 'Sy', profils: ['CLIENT'], permissions: [] };

/** Routes d'un client connecté (rotation du refresh token au démarrage, puis /me). */
export const CONNECTE = { 'POST /auth/refresh': () => json(JETONS), 'GET /me': () => json(MOI_CLIENT), 'GET /compagnies': () => json([]) };

const RC = { garantie: { code: 'RC', libelle: 'Responsabilité civile' }, statut: 'ACCORDEE', montant: 61294 };
const VOL = { garantie: { code: 'VOL', libelle: 'Vol' }, statut: 'ACCORDEE', montant: 12600 };
export const VEHICULE_DEVIS = {
  categorie: 1, energie: 'ESSENCE', puissanceFiscaleCv: 8, remorque: false, nombrePlaces: 5,
  valeurNeuve: 8_000_000, valeurDeclaree: 6_000_000, immatriculation: 'DK-482-BC', annee: 2018,
};
export function devis(changement: Record<string, unknown> = {}) {
  return {
    id: 'devis-1', statut: 'VALIDE', compagnie: { code: 'AXA', nom: 'AXA Sénégal' }, vehicule: VEHICULE_DEVIS, lignes: [RC, VOL],
    dureeMois: 12, dureeJours: 0, dateDebut: '2026-12-01', dateFin: '2027-11-30', primeNette: 73894, frais: [], totalFrais: 0, primeTtc: 73894,
    fraisOperation: { taux: 5, montant: 3695 }, totalAPayer: 77589, valideJusquA: new Date(Date.now() + 25 * 60_000).toISOString(),
    piecesRequises: ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO', 'PIECE_IDENTITE_RECTO', 'PIECE_IDENTITE_VERSO'], piecesDeposees: [],
    reseau: null, contratId: null, creeLe: new Date().toISOString(), ...changement,
  };
}
export function paiement(changement: Record<string, unknown> = {}) {
  return {
    id: 'paie-1', devisId: 'devis-1', statut: 'EN_ATTENTE_CONFIRMATION', moyen: 'WAVE', montant: 77589, telephonePaiement: '+221774120815',
    urlPaiement: null, contratId: null, simulateur: true, creeLe: new Date().toISOString(), confirmeLe: null, ...changement,
  };
}
export function contrat(changement: Record<string, unknown> = {}) {
  return {
    id: 'contrat-1', numero: 'W24-AUTO-2026-000413', statut: 'ACTIF', compagnie: { code: 'AXA', nom: 'AXA Sénégal' }, vehicule: VEHICULE_DEVIS,
    lignes: [RC, VOL], dateDebut: '2026-12-01', dateFin: '2027-11-30', totalPaye: 77589,
    assure: { prenom: 'Karim', nom: 'Sy', telephone: '+221774120815' }, reseau: null, attestationDisponible: true, creeLe: new Date().toISOString(),
    paiement: { moyen: 'WAVE', payeLe: '2026-11-30T10:05:00Z' }, ...changement,
  };
}
