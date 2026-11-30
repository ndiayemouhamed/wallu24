import { Platform } from 'react-native';
import type { Api, Contrat, Devis, MoyenPaiement, Panne, TypePiece } from '../api/client';
import { referenceCourte } from '../api/client';
import { energie, lireMontant, type Reponses } from '../simulation/regles';
import { FORMULES } from '../simulation/offres';

export const PIECES: { type: TypePiece; titre: string; face: string }[] = [
  { type: 'CARTE_GRISE_RECTO', titre: 'Carte grise', face: 'devant' },
  { type: 'CARTE_GRISE_VERSO', titre: 'Carte grise', face: 'dos' },
  { type: 'PIECE_IDENTITE_RECTO', titre: "Pièce d'identité", face: 'devant' },
  { type: 'PIECE_IDENTITE_VERSO', titre: "Pièce d'identité", face: 'dos' },
];

export const MOYENS: { code: MoyenPaiement; nom: string; couleur: string; fond: string; application: string }[] = [
  { code: 'WAVE', nom: 'Wave', couleur: '#1A5FD0', fond: '#E3F1FF', application: 'Wave' },
  { code: 'ORANGE_MONEY', nom: 'Orange Money', couleur: '#B34700', fond: '#FFEDE0', application: 'Orange Money' },
  { code: 'FREE_MONEY', nom: 'Free Money', couleur: '#A3001B', fond: '#FFE6EA', application: 'Free Money' },
  { code: 'CARTE', nom: 'Carte bancaire', couleur: '#1A1E1D', fond: '#EEF0F3', application: 'la page de paiement' },
];

/** Délai pour valider un paiement (P32). */
export const ATTENTE_PAIEMENT_MS = 15 * 60 * 1000;

/** Demande de devis à partir de la simulation en cours. */
export function demandeDevis(r: Reponses, garanties: readonly string[], dureeMois: number, dateDebut: string, compagnie: string, immatriculation: string) {
  return {
    vehicule: {
      categorie: r.categorie ?? 1,
      energie: energie(r) ?? 'ESSENCE',
      puissanceFiscaleCv: r.cv,
      remorque: r.remorque,
      nombrePlaces: r.places,
      valeurNeuve: lireMontant(r.valeurNeuve) ?? 0,
      valeurDeclaree: lireMontant(r.valeurDeclaree) ?? 0,
      immatriculation: normaliserImmatriculation(immatriculation),
      annee: Number(r.annee),
    },
    garanties: [...garanties],
    dureeMois,
    dateDebut,
    compagnie,
  };
}

/** Même demande refaite à partir d'un devis expiré (prix recalculé). */
export function demandeDepuisDevis(d: Devis, demain: string) {
  return {
    vehicule: d.vehicule,
    garanties: d.lignes.map((l) => l.garantie.code),
    dureeMois: d.dureeMois,
    dateDebut: d.dateDebut < demain ? demain : d.dateDebut,
    compagnie: d.compagnie.code,
  };
}

export function garantiesChoisies(r: Reponses): readonly string[] {
  const f = FORMULES.find((x) => x.code === r.formule);
  return f ? f.garanties : r.garantiesPerso;
}

/** « dk 1234 ab » → « DK 1234 AB » (format accepté par l'API). */
export function normaliserImmatriculation(saisie: string): string {
  return saisie.toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').trim();
}
export function immatriculationValide(saisie: string): boolean {
  return /^[A-Z0-9][A-Z0-9 -]{1,29}$/.test(normaliserImmatriculation(saisie));
}

/** Clé d'idempotence d'un appui sur « Payer » (8 à 64 caractères). */
export function nouvelleCle(): string {
  const alea = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `mob-${Date.now().toString(36)}-${alea()}${alea()}`;
}

/** Durée restante « 4:32 ». */
export function minutesSecondes(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Nombre de jours entre deux dates AAAA-MM-JJ. */
export function joursEntre(de: string, a: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** Libellé d'échéance d'un contrat (maquette « Mes contrats »). */
export function echeance(c: Contrat, aujourdhui: string): string {
  if (c.statut === 'EN_ATTENTE_PAIEMENT') return 'En attente de paiement';
  if (c.statut === 'ANNULE') return 'Annulé';
  if (c.statut === 'EXPIRE') return 'Terminé';
  const avant = joursEntre(aujourdhui, c.dateDebut);
  if (avant === 1) return 'Commence demain';
  if (avant > 1) return `Commence dans ${avant} jours`;
  const reste = joursEntre(aujourdhui, c.dateFin);
  if (reste === 0) return "Finit aujourd'hui";
  return reste <= 30 ? `Finit dans ${reste} jour${reste > 1 ? 's' : ''}` : 'En cours';
}

/**
 * Envoie une photo ou un PDF (corps brut) ; renvoie la panne, ou null. Sur le web, le fichier
 * choisi est envoyé tel quel (la politique de sécurité de la page interdit de relire une URL blob:).
 */
export async function envoyerPiece(api: Api, devisId: string, type: TypePiece, source: Blob | string, typeMime: string | undefined): Promise<Panne | null> {
  let corps: Blob;
  try {
    corps = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  } catch {
    return { type: 'saisie', probleme: { type: 'about:blank', title: 'Photo illisible', status: 400, code: 'REQUETE_INVALIDE', detail: "La photo n'a pas pu être lue. Reprenez-la." } };
  }
  try {
    const rep = await api.session.fetch(new Request(`${api.session.baseUrl}/souscriptions/devis/${devisId}/pieces/${type}`, {
      method: 'PUT', headers: { 'Content-Type': typeMime || corps.type || 'image/jpeg' }, body: corps,
    }));
    if (rep.ok) return null;
    const probleme = await rep.json().catch(() => null);
    if ([400, 409, 413, 415, 422].includes(rep.status) && probleme) return { type: 'saisie', probleme };
    return { type: 'serveur', reference: referenceCourte(probleme) };
  } catch {
    return { type: 'reseau' };
  }
}

/**
 * Attestation PDF : ouverte dans un nouvel onglet sur le web ; enregistrée puis proposée au
 * partage sur téléphone. Renvoie false si le téléchargement a échoué.
 */
export async function ouvrirAttestation(api: Api, contrat: Contrat, partager: boolean): Promise<boolean> {
  const url = `${api.session.baseUrl}/contrats/${contrat.id}/attestation`;
  const nom = `attestation-${contrat.numero}.pdf`;
  if (Platform.OS === 'web') {
    const rep = await api.session.fetch(new Request(url)).catch(() => null);
    if (!rep?.ok) return false;
    const lien = URL.createObjectURL(await rep.blob());
    const a = document.createElement('a');
    a.href = lien;
    if (partager) a.download = nom; else a.target = '_blank';
    a.click();
    setTimeout(() => URL.revokeObjectURL(lien), 60_000);
    return true;
  }
  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  // Un premier appel par le client renouvelle le jeton s'il a expiré.
  await api.client.GET('/contrats/{id}', { params: { path: { id: contrat.id } } });
  try {
    const cible = new File(Paths.cache, nom);
    if (cible.exists) cible.delete();
    const fichier = await File.downloadFileAsync(url, cible, { headers: { Authorization: `Bearer ${api.session.jeton() ?? ''}` } });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(fichier.uri, { mimeType: 'application/pdf', dialogTitle: nom, UTI: 'com.adobe.pdf' });
    return true;
  } catch {
    return false;
  }
}

/** Nom de la formule d'un devis d'après ses garanties (« Confort »), sinon « Sur mesure ». */
export function nomFormule(codes: readonly string[]): string {
  const tri = [...codes].sort().join();
  return FORMULES.find((f) => [...f.garanties].sort().join() === tri)?.nom ?? 'Sur mesure';
}
