import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type Position = { latitude: number; longitude: number };
type Adresse = Pick<Location.LocationGeocodedAddress, 'name' | 'street' | 'streetNumber' | 'district' | 'city' | 'subregion' | 'region'>;

/** « Rond-point Sahm, Médina, Dakar » : rue (ou lieu nommé), quartier, ville ; sans doublon. */
export function formaterAdresse(a: Adresse): string {
  const rue = a.street ? [a.streetNumber, a.street].filter(Boolean).join(' ') : a.name;
  const morceaux = [rue, a.district, a.city ?? a.subregion ?? a.region].filter((x): x is string => !!x && !!x.trim());
  return morceaux.filter((x, i) => morceaux.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).join(', ');
}

export function coordonnees(p: Position): string {
  return `Position GPS ${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`;
}

/**
 * Bouton « Ici » : position du téléphone, puis adresse lisible quand le téléphone sait la trouver
 * (pas sur le web : on écrit alors les coordonnées).
 */
export async function lieuIci(): Promise<{ ok: true; lieu: string; position: Position } | { ok: false; message: string }> {
  try {
    const droit = await Location.requestForegroundPermissionsAsync();
    if (!droit.granted) return { ok: false, message: 'Autorisez la position dans les réglages, ou écrivez le lieu.' };
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const position = { latitude: p.coords.latitude, longitude: p.coords.longitude };
    let lieu = '';
    if (Platform.OS !== 'web') {
      const [adresse] = await Location.reverseGeocodeAsync(position).catch(() => []);
      if (adresse) lieu = formaterAdresse(adresse);
    }
    return { ok: true, lieu: lieu || coordonnees(position), position };
  } catch {
    return { ok: false, message: 'Position introuvable : écrivez le lieu.' };
  }
}
