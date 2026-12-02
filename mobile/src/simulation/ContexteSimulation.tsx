import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Resultat } from './offres';
import { REPONSES_VIDES, type Reponses } from './regles';

type Valeur = {
  reponses: Reponses;
  modifier: (changement: Partial<Reponses>) => void;
  recommencer: () => void;
  /** Résultats déjà calculés, par requête : changer de durée puis revenir ne rappelle pas l'API. */
  cache: Map<string, Resultat>;
};
const Contexte = createContext<Valeur | null>(null);

/**
 * Tests de responsivité (version web, e2e/) : Playwright pose des réponses avant le chargement
 * pour ouvrir directement les écrans de simulation. Sans effet dans l'application.
 */
function reponsesDeTest(): Partial<Reponses> | undefined {
  return Platform.OS === 'web' ? (globalThis as { __WALLOO24_REPONSES__?: Partial<Reponses> }).__WALLOO24_REPONSES__ : undefined;
}

/** Réponses de la simulation, gardées d'un écran à l'autre (et après une erreur réseau). */
export function FournisseurSimulation({ children, initial = REPONSES_VIDES }: { children: ReactNode; initial?: Reponses }) {
  const [reponses, setReponses] = useState<Reponses>(() => ({ ...initial, ...reponsesDeTest() }));
  const modifier = useCallback((c: Partial<Reponses>) => setReponses((r) => ({ ...r, ...c })), []);
  const cache = useRef(new Map<string, Resultat>()).current;
  const recommencer = useCallback(() => { setReponses(REPONSES_VIDES); cache.clear(); }, [cache]);
  const valeur = useMemo(() => ({ reponses, modifier, recommencer, cache }), [reponses, modifier, recommencer, cache]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSimulation(): Valeur {
  const c = useContext(Contexte);
  if (!c) throw new Error('useSimulation hors de FournisseurSimulation');
  return c;
}
