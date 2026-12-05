import type { Api } from '../api/client';
import type { components } from '../api/schema';
import { bornerCv, bornerPlaces, CYLINDREE_MAX, estMoto, type Carburant, type Reponses } from './regles';

/**
 * Lecture automatique de la carte grise (décision du 05/12/2026, comme Wave) : photo du recto puis du
 * verso au début du parcours, lecture par le serveur, puis l'écran « Votre véhicule » prérempli que le
 * client vérifie. Les deux photos servent ensuite de pièces justificatives.
 */
export type CarteGriseLue = components['schemas']['CarteGriseLue'];

/** Photo prise sur le téléphone (uri) ou choisie sur le web (file). */
export type Photo = { uri: string; file?: Blob; typeMime?: string };

/** Ce que la simulation garde en mémoire (jamais sur le téléphone ni le serveur avant le devis). */
export type CarteGriseSimulation = { recto: Photo; verso: Photo; lue: CarteGriseLue | null };

/** Échec de lecture : carte illisible (reprendre les photos) ou lecture impossible pour l'instant. */
export type EchecLecture = 'illisible' | 'indisponible' | 'reseau';

/** Partie de formulaire : un fichier sur le web, la forme { uri, name, type } attendue par React Native ailleurs. */
function partie(photo: Photo, nom: string): Blob {
  if (photo.file) return photo.file;
  return { uri: photo.uri, name: `${nom}.jpg`, type: photo.typeMime || 'image/jpeg' } as unknown as Blob;
}

/** POST /simulations/carte-grise/lecture ; ne lève jamais. */
export async function lireCarteGrise(api: Api, recto: Photo, verso: Photo): Promise<{ ok: true; lue: CarteGriseLue } | { ok: false; echec: EchecLecture }> {
  const corps = new FormData();
  corps.append('recto', partie(recto, 'recto'));
  corps.append('verso', partie(verso, 'verso'));
  let rep: Response;
  try {
    rep = await api.session.fetch(new Request(`${api.session.baseUrl}/simulations/carte-grise/lecture`, { method: 'POST', body: corps }));
  } catch {
    return { ok: false, echec: 'reseau' };
  }
  if (rep.ok) {
    const lue = (await rep.json().catch(() => null)) as CarteGriseLue | null;
    return lue ? { ok: true, lue } : { ok: false, echec: 'indisponible' };
  }
  const probleme = (await rep.json().catch(() => null)) as { code?: string } | null;
  if ([413, 415, 422].includes(rep.status) || probleme?.code === 'CARTE_GRISE_ILLISIBLE') return { ok: false, echec: 'illisible' };
  return { ok: false, echec: 'indisponible' };
}

const CARBURANTS_LUS: Record<string, Carburant> = { ESSENCE: 'ESSENCE', DIESEL: 'DIESEL', ELECTRIQUE: 'ELECTRIQUE', HYBRIDE: 'HYBRIDE' };

/**
 * Réponses de l'écran « Votre véhicule » préremplies avec ce qui a été lu. Un champ non lu garde la
 * valeur déjà saisie. Voiture : immatriculation, année, places, carburant, puissance, marque.
 * Moto : immatriculation, année, cylindrée, engin, marque.
 */
export function reponsesLues(lue: CarteGriseLue, r: Pick<Reponses, 'categorie'>): Partial<Reponses> {
  const c: Partial<Reponses> = {};
  if (lue.immatriculation) c.immatriculation = lue.immatriculation;
  const annee = lue.datePremiereMiseEnCirculation?.slice(0, 4);
  if (annee && /^\d{4}$/.test(annee)) c.annee = annee;
  if (lue.marque) c.marque = [lue.marque, lue.modele].filter(Boolean).join(' ').slice(0, 50);
  if (estMoto(r)) {
    if (lue.cylindreeCm3 && lue.cylindreeCm3 <= CYLINDREE_MAX) c.cylindree = String(lue.cylindreeCm3);
    if (lue.engin) c.engin = lue.engin;
    return c;
  }
  if (lue.places) c.places = bornerPlaces(lue.places);
  if (lue.puissanceCv) c.cv = bornerCv(lue.puissanceCv);
  const carburant = lue.energie ? CARBURANTS_LUS[lue.energie] : undefined;
  if (carburant) { c.carburant = carburant; c.moteurHybride = null; }
  return c;
}

const LIBELLES: Record<string, string> = {
  immatriculation: 'immatriculation', datePremiereMiseEnCirculation: 'année', energie: 'carburant',
  puissanceCv: 'puissance', places: 'places', cylindreeCm3: 'cylindrée', marque: 'marque', modele: 'modèle',
};

/** « puissance, places » : champs lus avec un doute, parmi ceux de l'écran. */
export function aVerifier(lue: CarteGriseLue, r: Pick<Reponses, 'categorie'>): string {
  const ecran = estMoto(r)
    ? ['immatriculation', 'datePremiereMiseEnCirculation', 'cylindreeCm3', 'marque', 'modele']
    : ['immatriculation', 'datePremiereMiseEnCirculation', 'energie', 'puissanceCv', 'places', 'marque', 'modele'];
  return lue.aVerifier.filter((n) => ecran.includes(n)).map((n) => LIBELLES[n]).join(', ');
}
