import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { REPONSES_VIDES, type Reponses } from './regles';

type Valeur = {
  reponses: Reponses;
  modifier: (changement: Partial<Reponses>) => void;
  recommencer: () => void;
};
const Contexte = createContext<Valeur | null>(null);

/** Réponses de la simulation, gardées d'un écran à l'autre (et après une erreur réseau). */
export function FournisseurSimulation({ children, initial = REPONSES_VIDES }: { children: ReactNode; initial?: Reponses }) {
  const [reponses, setReponses] = useState<Reponses>(initial);
  const modifier = useCallback((c: Partial<Reponses>) => setReponses((r) => ({ ...r, ...c })), []);
  const recommencer = useCallback(() => setReponses(REPONSES_VIDES), []);
  const valeur = useMemo(() => ({ reponses, modifier, recommencer }), [reponses, modifier, recommencer]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSimulation(): Valeur {
  const c = useContext(Contexte);
  if (!c) throw new Error('useSimulation hors de FournisseurSimulation');
  return c;
}
