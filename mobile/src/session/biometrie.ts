import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Connexion par Face ID ou empreinte : le numéro et le code secret sont gardés dans le trousseau
 * du téléphone, protégés par la biométrie (requireAuthentication). Ajouter une empreinte ou changer
 * de visage les rend illisibles : il faut alors se reconnecter avec le code et réactiver.
 *
 * Un repère non protégé (numéro seul) dit si la biométrie est activée, sans déclencher d'invite.
 */
const CLE_SECRET = 'walloo24.biometrie';
const CLE_REPERE = 'walloo24.biometrie.telephone';
const INVITE = 'Connexion à Walloo24';

export type Identifiants = { telephone: string; pin: string };

/** Capteur présent et au moins un visage ou une empreinte enregistré. Toujours faux en version web. */
export async function biometrieDisponible(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

/** « Face ID » si le téléphone reconnaît les visages, sinon « Empreinte digitale ». */
export async function nomBiometrie(): Promise<'Face ID' | 'Empreinte digitale'> {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    return types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ? 'Face ID' : 'Empreinte digitale';
  } catch {
    return 'Empreinte digitale';
  }
}

/** Numéro du compte pour lequel la biométrie est activée, ou null. */
export async function biometrieActivee(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try { return await SecureStore.getItemAsync(CLE_REPERE); } catch { return null; }
}

/** Active la biométrie ; faux si le client a annulé ou si le téléphone refuse. */
export async function activerBiometrie(id: Identifiants): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(CLE_SECRET, JSON.stringify(id), { requireAuthentication: true, authenticationPrompt: INVITE });
    await SecureStore.setItemAsync(CLE_REPERE, id.telephone);
    return true;
  } catch {
    return false;
  }
}

/** Lit le numéro et le code après Face ID / empreinte ; null si annulé ou devenu illisible. */
export async function lireIdentifiants(): Promise<Identifiants | null> {
  try {
    const brut = await SecureStore.getItemAsync(CLE_SECRET, { requireAuthentication: true, authenticationPrompt: INVITE });
    if (!brut) { await desactiverBiometrie(); return null; } // biométrie changée : clé invalidée
    const id = JSON.parse(brut) as Identifiants;
    return id.telephone && id.pin ? id : null;
  } catch {
    return null;
  }
}

export async function desactiverBiometrie(): Promise<void> {
  try { await SecureStore.deleteItemAsync(CLE_REPERE); } catch { /* déjà absent */ }
  try { await SecureStore.deleteItemAsync(CLE_SECRET, { requireAuthentication: true }); } catch { /* le repère suffit */ }
}
