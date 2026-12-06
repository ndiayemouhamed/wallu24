import type { Objet } from '../api/client';
import { dateCourte } from '../simulation/offres';
import { formaterMontant, libelleCarburant, type Reponses } from '../simulation/regles';
import { identifiantRepris, joursEntre, reponsesDepuisVehicule } from '../souscription/outils';

/** Couleur d'un état (pastilles de la maquette V3 « mes objets »). */
export type Ton = 'vert' | 'jaune' | 'rouge';
export const TONS: Record<Ton, { fond: string; texte: string; bord: string; carre: string; clair: string }> = {
  vert: { fond: '#EFFFE6', texte: '#1F6B00', bord: '#1F6B00', carre: '#1F6B00', clair: '#F6FFF2' },
  jaune: { fond: '#FFF4D6', texte: '#8A5A00', bord: '#E8B100', carre: '#8A5A00', clair: '#FFFBEB' },
  rouge: { fond: '#FFE7E6', texte: '#A30D00', bord: '#A30D00', carre: '#A30D00', clair: '#FFF5F4' },
};

/** Délai, en jours, sous lequel une échéance (assurance, visite technique) est signalée en jaune. */
export const BIENTOT_JOURS = 30;

export type EtatAssurance = { ton: Ton; libelle: string; aAssurer: boolean };

/** « Assuré jusqu'au 30/11/2027 », « Assurance finit le 12/12/2026 », « Pas assuré ». */
export function etatAssurance(o: Pick<Objet, 'assurance'>, aujourdhui: string): EtatAssurance {
  const a = o.assurance;
  if (!a) return { ton: 'rouge', libelle: 'Pas assuré', aAssurer: true };
  if (a.dateDebut > aujourdhui) return { ton: 'vert', libelle: `Assuré à partir du ${dateCourte(a.dateDebut)}`, aAssurer: false };
  if (joursEntre(aujourdhui, a.dateFin) <= BIENTOT_JOURS) return { ton: 'jaune', libelle: `Assurance finit le ${dateCourte(a.dateFin)}`, aAssurer: true };
  return { ton: 'vert', libelle: `Assuré jusqu'au ${dateCourte(a.dateFin)}`, aAssurer: false };
}

export type EtatVisite = { ton: Ton; libelle: string; detail: string };

/** Visite technique : dépassée (rouge), dans moins de 30 jours (jaune), sinon verte ; null sans date. */
export function etatVisite(fin: string | null, aujourdhui: string): EtatVisite | null {
  if (!fin) return null;
  const reste = joursEntre(aujourdhui, fin);
  if (reste < 0) return { ton: 'rouge', libelle: 'Visite technique dépassée', detail: `Dépassée depuis le ${dateCourte(fin)}` };
  const dans = reste === 0 ? "aujourd'hui" : `dans ${reste} jour${reste > 1 ? 's' : ''}`;
  if (reste <= BIENTOT_JOURS) return { ton: 'jaune', libelle: `Visite technique : ${dateCourte(fin)}`, detail: `À faire avant le ${dateCourte(fin)} (${dans})` };
  return { ton: 'vert', libelle: `Visite technique : ${dateCourte(fin)}`, detail: `Valable jusqu'au ${dateCourte(fin)}` };
}

/** « Toyota Corolla · 2019 », ou l'année seule. */
export function description(o: Pick<Objet, 'marque' | 'modele' | 'annee'>): string {
  const nom = [o.marque, o.modele].filter(Boolean).join(' ');
  return nom ? `${nom} · ${o.annee}` : `Véhicule de ${o.annee}`;
}

/** Usage d'après la catégorie du véhicule assuré. */
const USAGES: Record<number, string> = {
  1: 'Particulier', 2: 'Marchandises (privé)', 3: 'Marchandises (public)', 4: 'Voyageurs', 5: 'Moto',
};

/** Lignes de la fiche (maquette V3 « fiche du véhicule »). */
export function caracteristiques(o: Objet): { icone: 'auto' | 'moto' | 'carteGrise' | 'pompe' | 'eclair' | 'billet' | 'papiers'; libelle: string; valeur: string }[] {
  const v = o.vehicule;
  const lignes: ReturnType<typeof caracteristiques> = [];
  // Moto (catégorie 5) : engin et cylindrée, pas de carburant ni de puissance fiscale ; valeur si déclarée.
  if (v && v.categorie === 5) {
    lignes.push({ icone: 'moto', libelle: 'Usage', valeur: v.engin === 'TRIPORTEUR' ? 'Triporteur' : 'Moto' });
    if (v.cylindreeCm3) lignes.push({ icone: 'carteGrise', libelle: 'Cylindrée', valeur: `${v.cylindreeCm3}\u00a0cm³` });
    if (v.valeurDeclaree) lignes.push({ icone: 'billet', libelle: 'Valeur', valeur: `${formaterMontant(v.valeurDeclaree)} F` });
    lignes.push({ icone: 'papiers', libelle: 'Carte grise', valeur: o.carteGrise ? 'Ajoutée' : 'Pas encore' });
    return lignes;
  }
  if (v) {
    lignes.push({ icone: 'auto', libelle: 'Usage', valeur: v.categorie === 1 && v.usage ? (v.usage === 'PROFESSIONNEL' ? 'Professionnel' : 'Personnel') : USAGES[v.categorie] ?? `Catégorie ${v.categorie}` });
    const hybride = v.energie.startsWith('HYBRIDE_');
    lignes.push({ icone: 'pompe', libelle: 'Carburant', valeur: libelleCarburant({
      carburant: hybride ? 'HYBRIDE' : (v.energie as 'ESSENCE' | 'DIESEL' | 'ELECTRIQUE'),
      moteurHybride: hybride ? (v.energie.slice(8) as 'ESSENCE' | 'DIESEL') : null,
    }) });
  }
  lignes.push({ icone: 'eclair', libelle: 'Puissance', valeur: `${o.puissanceFiscaleCv} CV` });
  if (v) lignes.push({ icone: 'billet', libelle: 'Valeur', valeur: `${formaterMontant(v.valeurDeclaree)} F` });
  lignes.push({ icone: 'papiers', libelle: 'Carte grise', valeur: o.carteGrise ? 'Ajoutée' : 'Pas encore' });
  return lignes;
}

/**
 * « Assurer ce véhicule » : la simulation repart du véhicule du dernier contrat s'il y en a un,
 * sinon de ce que le client a saisi (plaque, année, puissance).
 */
export function reponsesDepuisObjet(o: Objet): Partial<Reponses> {
  const base = o.vehicule ? reponsesDepuisVehicule(o.vehicule) : { brancheId: 1, categorie: 1 };
  return { ...base, immatriculation: identifiantRepris(o.immatriculation), annee: String(o.annee), cv: o.puissanceFiscaleCv };
}

/** JJ/MM/AAAA → AAAA-MM-JJ ; null si la date n'existe pas. */
export function lireDate(saisie: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(saisie.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** Saisie de date en cours : chiffres seuls, barres ajoutées (« 1503 » → « 15/03 »). */
export function formaterDate(saisie: string): string {
  const c = saisie.replace(/\D/g, '').slice(0, 8);
  return [c.slice(0, 2), c.slice(2, 4), c.slice(4)].filter(Boolean).join('/');
}

