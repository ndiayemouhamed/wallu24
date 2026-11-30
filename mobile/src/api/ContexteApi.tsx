import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { creerClient, type ClientApi } from './client';

const Contexte = createContext<ClientApi | null>(null);

export function FournisseurApi({ client, children }: { client?: ClientApi; children: ReactNode }) {
  const valeur = useMemo(() => client ?? creerClient(), [client]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useApi(): ClientApi {
  const c = useContext(Contexte);
  if (!c) throw new Error('useApi hors de FournisseurApi');
  return c;
}
