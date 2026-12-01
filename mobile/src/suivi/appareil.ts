import * as Device from 'expo-device';
import { Platform } from 'react-native';

/**
 * Appareil déclaré à la connexion, pour le journal des connexions du back office :
 * « Samsung SM-A155F · Android 14 », « iPhone 13 · iOS 18.1 », « Web · Windows ».
 */
export function nomAppareil(): string {
  const modele = Platform.OS === 'web' ? 'Web' : [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || 'Téléphone';
  const systeme = [Device.osName, Platform.OS === 'web' ? null : Device.osVersion].filter(Boolean).join(' ');
  return (systeme ? `${modele} · ${systeme}` : modele).slice(0, 120);
}
