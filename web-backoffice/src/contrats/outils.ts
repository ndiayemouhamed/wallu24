import type { components } from '../api/schema';
import type { Moi } from '../api/client';
import { peut } from '../auth/SessionContexte';

export type Contrat = components['schemas']['Contrat'];
export type StatutContrat = components['schemas']['StatutContrat'];

/** Permission « Suivre la base contrats » (docs/rbac) ; la plateforme voit tous les contrats. */
export const SUIVRE_CONTRATS = '39sb';
export const voitContrats = (moi: Moi) => peut(moi, SUIVRE_CONTRATS) && (moi.profils.includes('ADMIN_PLATEFORME') || !!moi.operateurId);

export const STATUTS: Record<StatutContrat, { libelle: string; classe: string }> = {
  ACTIF: { libelle: 'Actif', classe: 'actif' },
  EN_ATTENTE_PAIEMENT: { libelle: 'Paiement en attente', classe: 'a-traiter' },
  EXPIRE: { libelle: 'Expiré', classe: 'inactif' },
  ANNULE: { libelle: 'Annulé', classe: 'inactif' },
};

export const MOYENS: Record<components['schemas']['MoyenPaiement'], string> = {
  WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', FREE_MONEY: 'Free Money', CARTE: 'Carte bancaire',
};

/** 115815 → « 115 815 F ». */
export const fcfa = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n).replace(/\s/g, ' ')} F`;

export const nomAssure = (c: Contrat) => [c.assure.prenom, c.assure.nom].filter(Boolean).join(' ') || c.assure.telephone;

/** Mois proposés dans le filtre « Période » : le mois en cours et les 11 précédents. */
export function moisRecents(aujourdhui = new Date()): { valeur: string; libelle: string; du: string; au: string }[] {
  const r = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(aujourdhui.getUTCFullYear(), aujourdhui.getUTCMonth() - i, 1));
    const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    const libelle = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    r.push({ valeur: d.toISOString().slice(0, 7), libelle: libelle.charAt(0).toUpperCase() + libelle.slice(1),
      du: d.toISOString().slice(0, 10), au: fin.toISOString().slice(0, 10) });
  }
  return r;
}

/** Enregistre un blob sous un nom de fichier (export CSV, PDF). */
export function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
