import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/**
 * Mises à jour silencieuses (EAS Update, canal « production ») : au lancement, expo-updates
 * vérifie et télécharge seul la dernière version du code (app.json, checkAutomatically ON_LOAD) ;
 * elle s'applique au lancement suivant. Ici, en plus : vérification au retour au premier plan, et
 * rechargement quand l'application revient après une longue absence (personne n'est en pleine
 * saisie). Jamais d'erreur visible : sans réseau, on réessaiera plus tard.
 */
export const ABSENCE_AVANT_RECHARGEMENT_MS = 60 * 60 * 1000;

export function miseAJourPossible(): boolean {
  return Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;
}

/** Vérifie et télécharge en arrière-plan ; true si une nouvelle version attend le prochain lancement. */
export async function telechargerMiseAJour(): Promise<boolean> {
  if (!miseAJourPossible()) return false;
  try {
    const verification = await Updates.checkForUpdateAsync();
    if (!verification.isAvailable) return false;
    const resultat = await Updates.fetchUpdateAsync();
    return resultat.isNew;
  } catch {
    return false;
  }
}

/** Applique tout de suite la version téléchargée (retour après une longue absence seulement). */
export async function appliquerMiseAJour(): Promise<void> {
  if (!miseAJourPossible()) return;
  try {
    await Updates.reloadAsync();
  } catch {
    // s'appliquera au prochain lancement
  }
}
