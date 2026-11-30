import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Où garder le refresh token : trousseau chiffré du téléphone, ou stockage du navigateur (version web). */
export interface Coffre {
  lire(): Promise<string | null>;
  ecrire(valeur: string | null): Promise<void>;
}

const CLE = 'walloo24.refresh';

export const coffreAppareil: Coffre = Platform.OS === 'web'
  ? {
      async lire() {
        try { return globalThis.localStorage?.getItem(CLE) ?? null; } catch { return null; }
      },
      async ecrire(v) {
        try { if (v) globalThis.localStorage?.setItem(CLE, v); else globalThis.localStorage?.removeItem(CLE); } catch { /* navigation privée */ }
      },
    }
  : {
      lire: () => SecureStore.getItemAsync(CLE),
      ecrire: (v) => (v ? SecureStore.setItemAsync(CLE, v) : SecureStore.deleteItemAsync(CLE)),
    };

/** Coffre en mémoire (tests). */
export function coffreMemoire(initial: string | null = null): Coffre {
  let valeur = initial;
  return { async lire() { return valeur; }, async ecrire(v) { valeur = v; } };
}
