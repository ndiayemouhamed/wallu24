import * as SecureStore from 'expo-secure-store';
import { usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { useApi } from '../api/ContexteApi';
import { VERSION_APP } from '../application/nouveautes';
import { JournalParcours, type NomEvenement, type Proprietes, type StockageAppareil } from './journal';

type Noter = (nom: NomEvenement, proprietes?: Proprietes) => void;

/** Sans fournisseur (tests d'écrans), le journal ne fait rien. */
const Contexte = createContext<Noter>(() => undefined);
const ContexteAppareil = createContext<Promise<string | null>>(Promise.resolve(null));

const CLE = 'walloo24.appareil';
const stockageAppareil: StockageAppareil = Platform.OS === 'web'
  ? {
      async lire() { try { return globalThis.localStorage?.getItem(CLE) ?? null; } catch { return null; } },
      async ecrire(v) { try { globalThis.localStorage?.setItem(CLE, v); } catch { /* navigation privée */ } },
    }
  : { lire: () => SecureStore.getItemAsync(CLE), ecrire: (v) => SecureStore.setItemAsync(CLE, v) };

const plateforme = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

/** Journal des parcours de l'application : écrans vus (automatique) et étapes notées par les écrans. */
export function FournisseurJournal({ children }: { children: ReactNode }) {
  const client = useApi();
  const journal = useMemo(() => new JournalParcours(client, plateforme, VERSION_APP, stockageAppareil), [client]);
  const chemin = usePathname();

  useEffect(() => { journal.ecranVu(chemin); }, [journal, chemin]);
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (etat) => { if (etat !== 'active') void journal.vider(); });
    return () => abonnement.remove();
  }, [journal]);

  const noter = useMemo<Noter>(() => (nom, proprietes) => journal.noter(nom, proprietes), [journal]);
  return (
    <ContexteAppareil.Provider value={journal.appareil}>
      <Contexte.Provider value={noter}>{children}</Contexte.Provider>
    </ContexteAppareil.Provider>
  );
}

/** Noter une étape du parcours : `noter('devis_cree', { compagnie: 'AXA' })`. */
export function useJournal(): Noter {
  return useContext(Contexte);
}

/** Identifiant aléatoire de l'installation (null sans journal, dans les tests d'écrans). */
export function useAppareil(): Promise<string | null> {
  return useContext(ContexteAppareil);
}
