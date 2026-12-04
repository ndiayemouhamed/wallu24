import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Petite valeur gardée sur l'appareil (trousseau du téléphone, stockage du navigateur en web). */
export interface Memoire {
  lire(): Promise<string | null>;
  ecrire(valeur: string): Promise<void>;
}

export function memoireAppareil(cle: string): Memoire {
  if (Platform.OS === 'web') {
    return {
      async lire() { try { return globalThis.localStorage?.getItem(cle) ?? null; } catch { return null; } },
      async ecrire(v) { try { globalThis.localStorage?.setItem(cle, v); } catch { /* navigation privée */ } },
    };
  }
  return {
    lire: () => SecureStore.getItemAsync(cle).catch(() => null),
    ecrire: (v) => SecureStore.setItemAsync(cle, v).catch(() => undefined),
  };
}

/** Mémoire de test. */
export function memoireTest(initial: string | null = null): Memoire & { valeur: () => string | null } {
  let v = initial;
  return { async lire() { return v; }, async ecrire(x) { v = x; }, valeur: () => v };
}
