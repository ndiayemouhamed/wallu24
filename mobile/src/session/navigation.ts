import { router } from 'expo-router';

/** Revenir là où le client était avant de créer son compte ou de se connecter (accueil ou offres). */
export function terminer(suite: string | undefined) {
  const cible = (suite && suite.startsWith('/') ? suite : '/') as '/';
  if (router.canDismiss()) router.dismissTo(cible);
  else router.replace(cible);
}

/**
 * Retour à l'accueil depuis n'importe quel écran : referme la pile jusqu'à l'accueil, ou le
 * remplace si l'accueil n'est pas dans la pile (page web rechargée sur un écran profond).
 */
export function accueil() {
  if (router.canDismiss()) router.dismissTo('/');
  else router.replace('/');
}

/** Écran précédent, ou l'accueil s'il n'y en a pas (lien ouvert directement, page rechargée). */
export function retour() {
  if (router.canGoBack()) router.back();
  else accueil();
}
