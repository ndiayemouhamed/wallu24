import { router } from 'expo-router';

/** Revenir là où le client était avant de créer son compte ou de se connecter (accueil ou offres). */
export function terminer(suite: string | undefined) {
  const cible = (suite && suite.startsWith('/') ? suite : '/') as '/';
  if (router.canDismiss()) router.dismissTo(cible);
  else router.replace(cible);
}
