import type { Probleme } from './client';

/** Messages affichés pour les codes stables de l'API (api/codes-erreur.md). */
const MESSAGES: Partial<Record<Probleme['code'], string>> = {
  IDENTIFIANTS_INVALIDES:
    'Login ou mot de passe incorrect. Après 3 essais, le compte est bloqué 15 minutes.',
  TROP_DE_REQUETES: 'Trop de tentatives. Patientez un instant avant de réessayer.',
  NON_AUTHENTIFIE: 'Votre session a expiré. Reconnectez-vous.',
  ACCES_REFUSE: "Votre compte n'a pas le droit de faire cette action.",
  RESSOURCE_INTROUVABLE: "Cet élément n'existe pas ou n'est pas visible pour votre compte.",
  VALEUR_DEJA_UTILISEE: 'Cette valeur est déjà utilisée.',
  CONFLIT_VERSION: "Quelqu'un a modifié cet élément entre-temps. Rechargez la page.",
  VALIDATION_ECHOUEE: 'Certains champs sont à corriger.',
  FICHIER_TROP_VOLUMINEUX: 'Fichier trop lourd : 1 Mo maximum.',
  TYPE_MEDIA_NON_SUPPORTE: 'Format non accepté : PNG, JPG ou SVG.',
};

export function messageErreur(p: Partial<Probleme> | undefined | null): string {
  if (p?.code && MESSAGES[p.code]) return MESSAGES[p.code]!;
  return 'Un problème technique est survenu. Réessayez dans un instant.';
}

/** Erreurs par champ, indexées par chemin (ex. « email »). */
export function erreursParChamp(p: Partial<Probleme> | undefined | null): Record<string, string> {
  return Object.fromEntries((p?.erreurs ?? []).map((e) => [e.champ, e.message]));
}
