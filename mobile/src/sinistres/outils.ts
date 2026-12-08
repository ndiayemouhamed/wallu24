import { referenceCourte, type Api, type Contrat, type Panne } from '../api/client';
import type { components } from '../api/schema';
import { lireDate } from '../objets/outils';
import { ajouterJours } from '../simulation/offres';
import type { NomIcone } from '../ui/Icone';

/**
 * Plaque de l'autre véhicule : format libre (véhicule étranger, ancienne plaque), contrairement au
 * véhicule du client (« DK 123 AB » ou châssis).
 */
const normaliserPlaqueTiers = (saisie: string) => saisie.toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').trim();
const plaqueTiersValide = (saisie: string) => /^[A-Z0-9][A-Z0-9 -]{1,29}$/.test(normaliserPlaqueTiers(saisie));

export type Sinistre = components['schemas']['Sinistre'];
export type SinistreDemande = components['schemas']['SinistreDemande'];
export type TypeSinistre = components['schemas']['TypeSinistre'];
export type Constat = components['schemas']['ConstatSinistre'];
export type Zone = components['schemas']['ZoneDegat'];
export type StatutSinistre = components['schemas']['StatutSinistre'];

/** Types de sinistre, dans l'ordre des tuiles de la maquette « Que s'est-il passé ? ». */
export const TYPES: { code: TypeSinistre; libelle: string; icone: NomIcone; couleur: string }[] = [
  { code: 'ACCIDENT', libelle: 'Accident', icone: 'sinistres', couleur: '#C23A3A' },
  { code: 'VOL', libelle: 'Vol', icone: 'cadenas', couleur: '#7A3DB8' },
  { code: 'BRIS_DE_GLACE', libelle: 'Bris de glace', icone: 'vitre', couleur: '#0B7A9B' },
  { code: 'INCENDIE', libelle: 'Incendie', icone: 'feu', couleur: '#C25A00' },
  { code: 'VANDALISME', libelle: 'Vandalisme', icone: 'rayure', couleur: '#5A5F73' },
  { code: 'AUTRE', libelle: 'Autre', icone: 'points', couleur: '#141C6B' },
];

export const CONSTATS: { code: Constat; libelle: string; icone: NomIcone; couleur: string }[] = [
  { code: 'AMIABLE', libelle: 'Constat amiable', icone: 'document', couleur: '#00796F' },
  { code: 'POLICE', libelle: 'Police', icone: 'police', couleur: '#141C6B' },
  { code: 'GENDARMERIE', libelle: 'Gendarmerie', icone: 'police', couleur: '#2F5D2F' },
  { code: 'AUCUN', libelle: 'Personne', icone: 'interdit', couleur: '#6B6F7E' },
];

/** Endroits du dessin de la voiture, puis tuiles sous le dessin. */
export const ZONES_DESSIN: { code: Zone; libelle: string }[] = [
  { code: 'AVANT', libelle: 'Avant' }, { code: 'ARRIERE', libelle: 'Arrière' },
  { code: 'GAUCHE', libelle: 'Côté gauche' }, { code: 'DROITE', libelle: 'Côté droit' },
];
export const ZONES_TUILES: { code: Zone; libelle: string; icone: NomIcone; couleur: string }[] = [
  { code: 'VITRES', libelle: 'Vitres', icone: 'vitre', couleur: '#0B7A9B' },
  { code: 'DESSOUS', libelle: 'Dessous', icone: 'auto', couleur: '#5A5F73' },
  { code: 'INCONNUE', libelle: 'Je ne sais pas', icone: 'points', couleur: '#6B6F7E' },
];
/** Types proposés : pas de bris de glace pour une moto. */
export function typesSinistre(moto: boolean): typeof TYPES {
  return moto ? TYPES.filter((t) => t.code !== 'BRIS_DE_GLACE') : TYPES;
}
/** Tuiles de la moto : pas de vitres, et le pictogramme de la moto pour le dessous. */
export function zonesTuiles(moto: boolean): typeof ZONES_TUILES {
  if (!moto) return ZONES_TUILES;
  return ZONES_TUILES.filter((z) => z.code !== 'VITRES').map((z) => (z.code === 'DESSOUS' ? { ...z, icone: 'moto' as NomIcone } : z));
}
const LIBELLES_ZONES: Record<Zone, string> = Object.fromEntries([...ZONES_DESSIN, ...ZONES_TUILES].map((z) => [z.code, z.libelle])) as Record<Zone, string>;

export const PHOTOS_MAX = 6;
export const TEMOINS_MAX = 3;

export function libelleType(t: TypeSinistre): string {
  return TYPES.find((x) => x.code === t)?.libelle ?? t;
}
export function libelleConstat(c: Constat): string {
  return CONSTATS.find((x) => x.code === c)?.libelle ?? c;
}
export function libelleZones(zones: Zone[]): string {
  if (!zones.length) return 'Non précisé';
  const l = zones.map((z) => LIBELLES_ZONES[z]);
  return l.map((x, i) => (i === 0 ? x : x.charAt(0).toLowerCase() + x.slice(1))).join(', ');
}

export type Photo = { uri: string; fichier?: Blob; type?: string };
export type Temoin = { nom: string; telephone: string };

/** Ce que le client a rempli, tel qu'il l'a écrit (dates JJ/MM/AAAA). */
export type Saisie = {
  type: TypeSinistre | null;
  date: string;
  heure: string;
  lieu: string;
  position: { latitude: number; longitude: number } | null;
  autreConducteur: boolean;
  conducteurNom: string;
  conducteurTelephone: string;
  conducteurPermis: string;
  autreVehicule: boolean | null;
  tiersImmatriculation: string;
  tiersAssureur: string;
  tiersConducteur: string;
  tiersTelephone: string;
  blesses: boolean | null;
  constat: Constat | null;
  temoins: Temoin[];
  zones: Zone[];
  photos: Photo[];
  circonstances: string;
};

export function saisieVide(dateDuJour: string): Saisie {
  return {
    type: null, date: dateDuJour, heure: '', lieu: '', position: null, autreConducteur: false, conducteurNom: '', conducteurTelephone: '', conducteurPermis: '',
    autreVehicule: null, tiersImmatriculation: '', tiersAssureur: '', tiersConducteur: '', tiersTelephone: '', blesses: null, constat: null,
    temoins: [], zones: [], photos: [], circonstances: '',
  };
}

export type Erreurs = Partial<Record<
  'type' | 'date' | 'heure' | 'lieu' | 'conducteurNom' | 'conducteurTelephone' | 'autreVehicule' | 'tiersImmatriculation' | 'tiersTelephone'
  | 'blesses' | 'constat' | 'temoins', string>>;

/** Saisie d'heure : chiffres seuls, deux-points ajoutés (« 1830 » → « 18:30 »). */
export function formaterHeure(saisie: string): string {
  const c = saisie.replace(/\D/g, '').slice(0, 4);
  return c.length > 2 ? `${c.slice(0, 2)}:${c.slice(2)}` : c;
}
export function heureValide(h: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
}
export function nettoyerTelephone(t: string): string {
  return t.replace(/[^0-9+ ]/g, '').replace(/\s+/g, ' ').trim();
}
export function telephoneValide(t: string): boolean {
  return /^[0-9+ ]{7,20}$/.test(nettoyerTelephone(t));
}

/** Erreurs de l'étape (1 : quoi, quand, où ; 2 : les personnes ; 3 : dégâts, rien d'obligatoire). */
export function verifierEtape(etape: 1 | 2 | 3, s: Saisie, aujourdhui: string, periode: { debut: string; fin: string }): Erreurs {
  const e: Erreurs = {};
  if (etape === 1) {
    if (!s.type) e.type = 'Choisissez ce qui s\'est passé';
    const d = lireDate(s.date);
    if (!d) e.date = 'Date au format JJ/MM/AAAA';
    else if (d > aujourdhui) e.date = 'La date ne peut pas être dans le futur';
    else if (d < periode.debut || d > periode.fin) e.date = 'Votre contrat ne couvrait pas cette date';
    if (!heureValide(s.heure)) e.heure = 'Heure au format HH:MM, par exemple 18:30';
    if (s.lieu.trim().length < 2) e.lieu = 'Écrivez le lieu, par exemple « Rond-point Sahm, Dakar »';
  }
  if (etape === 2) {
    if (s.autreConducteur) {
      if (!s.conducteurNom.trim()) e.conducteurNom = 'Écrivez le nom du conducteur';
      if (!telephoneValide(s.conducteurTelephone)) e.conducteurTelephone = 'Numéro de téléphone, par exemple 77 123 45 67';
    }
    if (s.autreVehicule === null) e.autreVehicule = 'Répondez oui ou non';
    if (s.autreVehicule) {
      if (!plaqueTiersValide(s.tiersImmatriculation)) e.tiersImmatriculation = 'Écrivez la plaque, par exemple DK 123 AB';
      if (s.tiersTelephone.trim() && !telephoneValide(s.tiersTelephone)) e.tiersTelephone = 'Numéro de téléphone, par exemple 77 123 45 67';
    }
    if (s.blesses === null) e.blesses = 'Répondez oui ou non';
    if (!s.constat) e.constat = 'Choisissez qui a constaté';
    if (s.temoins.some((t) => !t.nom.trim() || (t.telephone.trim() && !telephoneValide(t.telephone)))) e.temoins = 'Écrivez le nom (et un bon numéro) de chaque témoin';
  }
  return e;
}

/** Corps de POST /contrats/{id}/sinistres ; la saisie doit avoir passé les étapes 1 et 2. */
export function construireDemande(s: Saisie): SinistreDemande {
  const vide = (t: string) => t.trim() || undefined;
  return {
    type: s.type!, date: lireDate(s.date)!, heure: s.heure, lieu: s.lieu.trim(), position: s.position,
    conducteur: s.autreConducteur
      ? { nom: s.conducteurNom.trim(), telephone: nettoyerTelephone(s.conducteurTelephone), numeroPermis: vide(s.conducteurPermis) }
      : null,
    tiers: s.autreVehicule
      ? {
        immatriculation: normaliserPlaqueTiers(s.tiersImmatriculation), assureur: vide(s.tiersAssureur),
        conducteur: vide(s.tiersConducteur), telephone: s.tiersTelephone.trim() ? nettoyerTelephone(s.tiersTelephone) : undefined,
      }
      : null,
    blesses: s.blesses!, constat: s.constat!,
    temoins: s.temoins.map((t) => ({ nom: t.nom.trim(), telephone: t.telephone.trim() ? nettoyerTelephone(t.telephone) : undefined })),
    zones: s.zones, circonstances: s.circonstances.trim() || null,
  };
}

/** Envoie une photo de la déclaration ; null si elle est enregistrée. */
export async function envoyerPhoto(api: Api, sinistreId: string, photo: Photo): Promise<Panne | null> {
  let corps: Blob;
  try {
    corps = photo.fichier ?? (await (await fetch(photo.uri)).blob());
  } catch {
    return { type: 'saisie', probleme: { type: 'about:blank', title: 'Photo illisible', status: 400, code: 'REQUETE_INVALIDE', detail: "La photo n'a pas pu être lue." } };
  }
  try {
    const rep = await api.session.fetch(new Request(`${api.session.baseUrl}/sinistres/${sinistreId}/photos`, {
      method: 'POST', headers: { 'Content-Type': photo.type || corps.type || 'image/jpeg' }, body: corps,
    }));
    if (rep.ok) return null;
    const probleme = await rep.json().catch(() => null);
    if ([400, 413, 415].includes(rep.status) && probleme) return { type: 'saisie', probleme };
    return { type: 'serveur', reference: referenceCourte(probleme) };
  } catch {
    return { type: 'reseau' };
  }
}

/** Un sinistre survenu juste avant la fin du contrat se déclare encore pendant ce délai. */
const DELAI_APRES_FIN = 30;

/** Contrats sur lesquels on peut déclarer : payés, commencés, finis depuis moins de 30 jours. */
export function contratsDeclarables(contrats: Contrat[], jour: string): Contrat[] {
  return contrats.filter((c) => (c.statut === 'ACTIF' || c.statut === 'EXPIRE') && c.dateDebut <= jour && c.dateFin >= ajouterJours(jour, -DELAI_APRES_FIN));
}

/** Statut vu par le client, couleurs de la maquette « Mes déclarations ». */
export const STATUTS: Record<StatutSinistre, { libelle: string; fond: string; texte: string }> = {
  ENVOYEE: { libelle: 'Envoyée', fond: '#E6E9FF', texte: '#141C6B' },
  EN_COURS: { libelle: 'En cours', fond: '#E6E9FF', texte: '#141C6B' },
  CLOS: { libelle: 'Clos', fond: '#EFFFE6', texte: '#1F6B00' },
};

/** Dernier message de l'assureur, s'il y en a un. */
export function dernierMessage(s: Pick<Sinistre, 'suivi'>): string | null {
  for (let i = s.suivi.length - 1; i >= 0; i -= 1) if (s.suivi[i].message) return s.suivi[i].message;
  return null;
}
