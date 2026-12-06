import { estMoto, formaterMontant, libelleCarburant, libelleMoto, lireMontant, type Reponses } from './regles';

/**
 * Simulation en cours, gardée sur le téléphone : si l'application se ferme ou si le réseau coupe,
 * le client la reprend depuis l'accueil (« Reprendre ma simulation ») au lieu de tout ressaisir.
 * Rien n'est envoyé au serveur. Effacée quand un devis est créé ou qu'une nouvelle simulation commence.
 */
export type Brouillon = { reponses: Reponses; etape: EtapeSimulation; enregistreLe: string };

/** Écrans de la simulation où l'on peut reprendre, dans l'ordre du parcours. */
export const ETAPES = ['/simulation/vehicule', '/simulation/formules', '/simulation/garanties', '/simulation/valeur', '/simulation/offres'] as const;
export type EtapeSimulation = (typeof ETAPES)[number];

/** Au-delà, le brouillon est oublié (prix et barèmes ont pu changer). */
export const DUREE_BROUILLON_MS = 7 * 24 * 3600_000;

export const CLE_BROUILLON = 'walloo24.simulation.brouillon';

export function estEtape(chemin: string): chemin is EtapeSimulation {
  return (ETAPES as readonly string[]).includes(chemin);
}

/** Un brouillon ne vaut la peine d'être gardé qu'une fois le véhicule commencé. */
export function aGarder(r: Reponses): boolean {
  return r.brancheId !== null && r.categorie !== null
    && (r.carburant !== null || r.valeurDeclaree !== '' || r.annee !== '' || !!r.cylindree);
}

/** Lit un brouillon enregistré ; null s'il est absent, illisible ou trop ancien. */
export function lireBrouillon(texte: string | null, maintenant = Date.now()): Brouillon | null {
  if (!texte) return null;
  try {
    const b = JSON.parse(texte) as Partial<Brouillon>;
    if (!b || typeof b !== 'object' || !b.reponses || typeof b.enregistreLe !== 'string' || !b.etape || !estEtape(b.etape)) return null;
    const age = maintenant - Date.parse(b.enregistreLe);
    if (!Number.isFinite(age) || age < 0 || age > DUREE_BROUILLON_MS) return null;
    if (!aGarder(b.reponses as Reponses)) return null;
    return b as Brouillon;
  } catch {
    return null;
  }
}

/**
 * Écrans à empiler pour reprendre à l'étape enregistrée, en gardant le retour arrière :
 * formules → [véhicule, formules] ; garanties → [véhicule, formules, garanties].
 */
export function cheminsReprise(etape: EtapeSimulation): EtapeSimulation[] {
  if (etape === '/simulation/offres') return ['/simulation/vehicule', '/simulation/formules', '/simulation/offres'];
  if (etape === '/simulation/valeur') return ['/simulation/vehicule', '/simulation/formules', '/simulation/valeur'];
  return ETAPES.slice(0, ETAPES.indexOf(etape) + 1);
}

/** « Essence · 8 CV · 6 000 000 F » (ce qui est déjà rempli). */
export function resumeBrouillon(r: Reponses): string {
  if (estMoto(r)) return libelleMoto(r);
  const valeur = lireMontant(r.valeurDeclaree);
  return [r.carburant ? libelleCarburant(r) : null, `${r.cv} CV`, valeur ? `${formaterMontant(valeur)}\u00a0F` : null]
    .filter(Boolean).join(' · ');
}
