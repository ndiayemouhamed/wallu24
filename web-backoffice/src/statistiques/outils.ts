import type { Moi } from '../api/client';
import { estPlateforme } from '../auth/SessionContexte';

/** Statistiques et journal des connexions : plateforme seulement. */
export const voitStatistiques = (moi: Moi) => estPlateforme(moi);

/** Date du jour à Dakar (AAAA-MM-JJ), décalée de quelques jours. */
export const jourDakar = (decalage = 0) => new Date(Date.now() + decalage * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });

/** « 01/12 08:42:10 », heure de Dakar. */
export const heureDakar = (iso: string) => new Date(iso).toLocaleString('fr-FR', {
  timeZone: 'Africa/Dakar', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

export const ACTIONS: Record<string, string> = {
  'IAM.CONNEXION': 'Connexion',
  'IAM.DECONNEXION': 'Déconnexion',
  'IAM.COMPTE_BLOQUE': 'Compte bloqué',
  'IAM.REFRESH_TOKEN_REUTILISE': 'Jeton réutilisé (vol possible)',
};

export const CANAUX: Record<string, string> = {
  TELEPHONE_PIN: 'Application (code secret)',
  LOGIN_MOT_DE_PASSE: 'Back office (mot de passe)',
  INSCRIPTION: 'Inscription',
};

export const RAISONS: Record<string, string> = {
  SECRET_INCORRECT: 'Code ou mot de passe faux',
  COMPTE_INCONNU: 'Compte inconnu',
  COMPTE_BLOQUE: 'Compte bloqué',
  COMPTE_INACTIF: 'Compte désactivé',
};
