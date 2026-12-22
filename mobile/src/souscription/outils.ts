import { Platform } from 'react-native';
import type { Api, Contrat, Devis, MoyenPaiement, Panne, TypePiece } from '../api/client';
import { referenceCourte } from '../api/client';
import { formaterMontant, type Reponses } from '../simulation/regles';
import { finDuree, FORMULES, FORMULES_MOTO, formulesPour, vehiculeApi } from '../simulation/offres';

export const PIECES: { type: TypePiece; titre: string; face: string }[] = [
  { type: 'CARTE_GRISE_RECTO', titre: 'Carte grise', face: 'devant' },
  { type: 'CARTE_GRISE_VERSO', titre: 'Carte grise', face: 'dos' },
  { type: 'PIECE_IDENTITE_RECTO', titre: "Pièce d'identité", face: 'devant' },
  { type: 'PIECE_IDENTITE_VERSO', titre: "Pièce d'identité", face: 'dos' },
];

/** Pièces exigées pour le devis (BO-T6), dans l'ordre d'affichage. */
export function piecesAFournir(requises: readonly TypePiece[]) {
  return PIECES.filter((p) => requises.includes(p.type));
}

/**
 * Pièce d'identité facultative (décision du 05/12/2026) : proposée quand le produit n'en exige aucune
 * face. Un produit qui exige une face de l'identité ne montre que celle-ci, obligatoire.
 */
export function piecesFacultatives(requises: readonly TypePiece[]) {
  if (requises.some((t) => t.startsWith('PIECE_IDENTITE'))) return [];
  return PIECES.filter((p) => p.type.startsWith('PIECE_IDENTITE'));
}

/** « Carte grise et pièce d'identité, devant et dos », ou le détail quand toutes ne sont pas exigées. */
export function sousTitrePieces(pieces: readonly { type: TypePiece; titre: string; face: string }[]): string {
  if (pieces.length === PIECES.length) return "Carte grise et pièce d'identité, devant et dos";
  if (pieces.length === 0) return 'Aucune pièce à fournir';
  if (pieces.length === 2 && pieces.every((p) => p.type.startsWith('CARTE_GRISE'))) return 'Carte grise, devant et dos';
  return pieces.map((p) => `${p.titre} (${p.face})`).join(', ');
}

export const MOYENS: { code: MoyenPaiement; nom: string; logo: string; fond: string; couleur: string; application: string }[] = [
  { code: 'WAVE', nom: 'Wave', logo: 'WAVE', fond: '#1DC8F2', couleur: '#003D57', application: 'Wave' },
  { code: 'ORANGE_MONEY', nom: 'Orange Money', logo: 'ORANGE MONEY', fond: '#FF7900', couleur: '#1A1E1D', application: 'Orange Money' },
  { code: 'FREE_MONEY', nom: 'Free Money', logo: 'FREE MONEY', fond: '#E2001A', couleur: '#FFFFFF', application: 'Free Money' },
  { code: 'CARTE', nom: 'Carte bancaire', logo: 'VISA · MASTERCARD', fond: '#FFFFFF', couleur: '#1A1E1D', application: 'la page de paiement' },
];

/** Délai pour valider un paiement (P32). */
export const ATTENTE_PAIEMENT_MS = 15 * 60 * 1000;
/** Sans validation au bout de 2 minutes, l'écran d'attente aide le client (demande pas reçue, page fermée). */
export const AIDE_PAIEMENT_MS = 2 * 60 * 1000;

/** Demande de devis à partir de la simulation en cours. */
export function demandeDevis(r: Reponses, garanties: readonly string[], dureeMois: number, dateDebut: string, compagnie: string, immatriculation: string,
  dateFin: string | null = null) {
  return {
    vehicule: {
      ...vehiculeApi(r),
      immatriculation: normaliserImmatriculation(immatriculation),
      annee: Number(r.annee),
    },
    garanties: [...garanties],
    dureeMois,
    dateDebut,
    ...(dateFin ? { dateFin } : {}),
    compagnie,
  };
}

/** Même demande refaite à partir d'un devis expiré (prix recalculé) : même durée, début au plus tôt demain. */
export function demandeDepuisDevis(d: Devis, demain: string) {
  const dateDebut = d.dateDebut < demain ? demain : d.dateDebut;
  return {
    vehicule: d.vehicule,
    garanties: d.lignes.map((l) => l.garantie.code),
    dureeMois: d.dureeMois,
    dateDebut,
    ...(d.dureeJours ? { dateFin: finDuree(dateDebut, d.dureeMois, d.dureeJours) } : {}),
    compagnie: d.compagnie.code,
  };
}

export function garantiesChoisies(r: Reponses): readonly string[] {
  const f = formulesPour(r).find((x) => x.code === r.formule);
  return f ? f.garanties : r.garantiesPerso;
}

/**
 * Identification du véhicule : plaque au nouveau format « AB 123 YZ » (série, 3 chiffres, 2 lettres) ou à
 * l'ancien « DK 1234 AB » (code de ville, 4 chiffres, 2 lettres), ou, quand le
 * véhicule n'a pas encore de plaque, numéro de châssis (VIN) de 17 caractères sans I, O ni Q.
 */
export type TypeIdentifiant = 'plaque' | 'chassis';
const PLAQUE = /^[A-Z]{2} \d{3,4} [A-Z]{2}$/;
const CHASSIS = /^[A-HJ-NPR-Z0-9]{17}$/;
export const LONGUEUR_CHASSIS = 17;

/** Saisie de la plaque mise en forme au fil de la frappe : « ab123yz » → « AB 123 YZ », « dk1234ab » → « DK 1234 AB ». */
export function formaterPlaque(saisie: string): string {
  let region = '', chiffres = '', serie = '';
  for (const c of saisie.toUpperCase().replace(/[^A-Z0-9]/g, '')) {
    if (!chiffres && /[A-Z]/.test(c) && region.length < 2) region += c;
    else if (region.length === 2 && !serie && /\d/.test(c) && chiffres.length < 4) chiffres += c;
    else if (chiffres.length >= 3 && /[A-Z]/.test(c) && serie.length < 2) serie += c;
  }
  return [region, chiffres, serie].filter(Boolean).join(' ');
}

/** Numéro de châssis : lettres et chiffres en majuscules, 17 au plus. */
export function formaterChassis(saisie: string): string {
  return saisie.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LONGUEUR_CHASSIS);
}

export const plaqueValide = (s: string) => PLAQUE.test(s);
export const chassisValide = (s: string) => CHASSIS.test(s);

/** Plaque ou châssis : « DK-1234-AB » → « DK 1234 AB », « ab123yz » → « AB 123 YZ » ; un châssis perd ses espaces. */
export function normaliserImmatriculation(saisie: string): string {
  const compact = saisie.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z]{2}\d{3,4}[A-Z]{2}$/.test(compact) ? formaterPlaque(compact) : compact;
}
export function immatriculationValide(saisie: string): boolean {
  const n = normaliserImmatriculation(saisie);
  return plaqueValide(n) || chassisValide(n);
}
/** Valeur reprise d'un contrat ou d'un véhicule : au nouveau format, ou vide si elle n'y entre pas (à ressaisir). */
export function identifiantRepris(valeur: string): string {
  const n = normaliserImmatriculation(valeur);
  return plaqueValide(n) || chassisValide(n) ? n : '';
}
/** Type d'une valeur déjà saisie (pour rouvrir le bon onglet) : châssis seulement si elle en a la forme. */
export function typeIdentifiant(valeur: string): TypeIdentifiant {
  return chassisValide(normaliserImmatriculation(valeur)) ? 'chassis' : 'plaque';
}
/** Message d'aide quand la saisie n'est pas encore valide. */
export function erreurIdentifiant(type: TypeIdentifiant, valeur: string): string {
  if (type === 'plaque') return 'Écrivez la plaque comme ceci : AB 123 YZ ou DK 1234 AB';
  if (/[IOQ]/.test(valeur)) return 'Pas de lettre I, O ou Q : mettez 1 ou 0';
  return `Le numéro de châssis a ${LONGUEUR_CHASSIS} caractères (${valeur.length} saisis)`;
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

/** Vrai si l'assurance se termine dans 30 jours ou moins, dernier jour compris. */
export function finitBientot(c: Contrat, aujourdhui: string): boolean {
  const reste = joursEntre(aujourdhui, c.dateFin);
  return reste > 0 && reste < 30;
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
  // Formules Auto puis moto : leurs garanties ne se recouvrent pas (sauf la RC seule, « Essentiel » dans les deux).
  return [...FORMULES, ...FORMULES_MOTO].find((f) => [...f.garanties].sort().join() === tri)?.nom ?? 'Sur mesure';
}

/** « Auto » ou « Moto », d'après la catégorie du véhicule d'un devis ou d'un contrat. */
export function nomBranche(vehicule: unknown): string {
  return (vehicule as { categorie?: number } | null)?.categorie === 5 ? 'Moto' : 'Auto';
}

/** Part de la période du contrat déjà écoulée, de 0 à 1 (barre de « Mes contrats »). */
export function partEcoulee(c: Pick<Contrat, 'dateDebut' | 'dateFin'>, aujourdhui: string): number {
  const total = joursEntre(c.dateDebut, c.dateFin) + 1;
  return total <= 0 ? 0 : Math.min(1, Math.max(0, joursEntre(c.dateDebut, aujourdhui) / total));
}

/** Le contrat se termine dans moins de 30 jours (ou est terminé) : on propose de le renouveler. */
export function bientotFini(c: Contrat, aujourdhui: string): boolean {
  if (c.statut === 'EXPIRE') return true;
  return c.statut === 'ACTIF' && c.dateDebut <= aujourdhui && joursEntre(aujourdhui, c.dateFin) <= 30;
}

/** « Renouveler » : la simulation repart du véhicule du contrat. */
export function reponsesDepuisVehicule(v: Contrat['vehicule']): Partial<Reponses> {
  const hybride = v.energie.startsWith('HYBRIDE_');
  return {
    brancheId: 1,
    categorie: v.categorie,
    immatriculation: identifiantRepris(v.immatriculation),
    annee: String(v.annee),
    places: v.nombrePlaces,
    carburant: hybride ? 'HYBRIDE' : (v.energie as 'ESSENCE' | 'DIESEL' | 'ELECTRIQUE'),
    moteurHybride: hybride ? (v.energie.slice(8) as 'ESSENCE' | 'DIESEL') : null,
    cv: v.puissanceFiscaleCv,
    valeurNeuve: formaterMontant(v.valeurNeuve),
    valeurDeclaree: formaterMontant(v.valeurDeclaree),
    remorque: v.remorque,
    usage: v.usage === 'PROFESSIONNEL' ? 'PROFESSIONNEL' as const : 'PERSONNEL' as const,
    // Moto : engin et cylindrée reprennent le contrat ; la valeur 0 (non déclarée) reste vide.
    ...(v.categorie === 5 ? {
      engin: v.engin === 'TRIPORTEUR' ? 'TRIPORTEUR' as const : 'MOTO' as const,
      cylindree: v.cylindreeCm3 ? String(v.cylindreeCm3) : '',
      valeurNeuve: v.valeurNeuve ? formaterMontant(v.valeurNeuve) : '',
      valeurDeclaree: v.valeurDeclaree ? formaterMontant(v.valeurDeclaree) : '',
    } : {}),
  };
}

/** Moyen de paiement lisible (« Wave »). */
export function nomMoyen(code: string | undefined | null): string {
  return MOYENS.find((m) => m.code === code)?.nom ?? 'paiement';
}
