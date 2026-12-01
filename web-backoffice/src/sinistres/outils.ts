import type { components } from '../api/schema';
import type { Moi } from '../api/client';
import { peut } from '../auth/SessionContexte';

export type Sinistre = components['schemas']['Sinistre'];
export type StatutSinistre = components['schemas']['StatutSinistre'];

/** Permission « Gérer les sinistres déclarés » (docs/rbac) ; la plateforme les voit tous. */
export const GERER_SINISTRES = '40gs';
export const voitSinistres = (moi: Moi) => peut(moi, GERER_SINISTRES);

export const STATUTS: Record<StatutSinistre, { libelle: string; classe: string }> = {
  ENVOYEE: { libelle: 'À traiter', classe: 'a-traiter' },
  EN_COURS: { libelle: 'En cours', classe: 'en-cours' },
  CLOS: { libelle: 'Clos', classe: 'clos' },
};

export const TYPES: Record<Sinistre['type'], string> = {
  ACCIDENT: 'Accident', VOL: 'Vol', BRIS_DE_GLACE: 'Bris de glace', INCENDIE: 'Incendie', VANDALISME: 'Vandalisme', AUTRE: 'Autre',
};
export const CONSTATS: Record<Sinistre['constat'], string> = {
  AMIABLE: 'Constat amiable', POLICE: 'Police', GENDARMERIE: 'Gendarmerie', AUCUN: 'Personne',
};
const ZONES: Record<Sinistre['zones'][number], string> = {
  AVANT: 'avant', ARRIERE: 'arrière', GAUCHE: 'côté gauche', DROITE: 'côté droit', VITRES: 'vitres', DESSOUS: 'dessous', INCONNUE: 'ne sait pas',
};
export function zones(z: Sinistre['zones']): string {
  if (!z.length) return 'Non précisé';
  const t = z.map((x) => ZONES[x]).join(', ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** « 2026-11-28 » → « 28/11/2026 ». */
export const jour = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
/** Instant → « 28/11/2026 · 19:00 » (heure de Dakar = UTC). */
export function horodatage(iso: string): string {
  const d = new Date(iso);
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} · ${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`;
}
export const nomAssure = (s: Sinistre) => `${s.assure.prenom} ${s.assure.nom}`.trim() || 'Client';
