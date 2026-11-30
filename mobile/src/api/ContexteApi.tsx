import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { creerApi, type Api, type ClientApi } from './client';

const Contexte = createContext<Api | null>(null);

export function FournisseurApi({ api, children }: { api?: Api; children: ReactNode }) {
  const valeur = useMemo(() => api ?? creerApi(), [api]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useApiComplete(): Api {
  const c = useContext(Contexte);
  if (!c) throw new Error('useApi hors de FournisseurApi');
  return c;
}

/** Client typé de l'API (jeton ajouté automatiquement quand le client est connecté). */
export function useApi(): ClientApi {
  return useApiComplete().client;
}
