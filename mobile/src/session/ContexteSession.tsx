import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { appeler, type Jetons, type Moi, type Panne } from '../api/client';
import { useApiComplete } from '../api/ContexteApi';

type Etat = { statut: 'chargement' } | { statut: 'anonyme' } | { statut: 'connecte'; moi: Moi };

type Valeur = {
  etat: Etat;
  /** Après l'inscription : les jetons sont déjà émis. */
  ouvrir: (jetons: Jetons) => Promise<void>;
  /** Téléphone + code secret ; renvoie la panne, ou null si la connexion a réussi. */
  connecter: (telephone: string, pin: string) => Promise<Panne | null>;
  deconnecter: () => Promise<void>;
};
const Contexte = createContext<Valeur | null>(null);

export function FournisseurSession({ children }: { children: ReactNode }) {
  const { session, client } = useApiComplete();
  const [etat, setEtat] = useState<Etat>({ statut: 'chargement' });

  const chargerMoi = useCallback(async () => {
    const r = await appeler(() => client.GET('/me'));
    setEtat(r.ok ? { statut: 'connecte', moi: r.donnees } : { statut: 'anonyme' });
  }, [client]);

  useEffect(() => {
    session.rafraichir().then((ok) => (ok ? chargerMoi() : setEtat({ statut: 'anonyme' })));
  }, [session, chargerMoi]);

  const ouvrir = useCallback(async (jetons: Jetons) => {
    await session.enregistrer(jetons);
    await chargerMoi();
  }, [session, chargerMoi]);

  const connecter = useCallback(async (telephone: string, pin: string) => {
    const r = await appeler(() => client.POST('/auth/login', { body: { type: 'TELEPHONE_PIN', telephone, pin, appareil: 'Application Walloo24' } }));
    if (!r.ok) return r.panne;
    await ouvrir(r.donnees);
    return null;
  }, [client, ouvrir]);

  const deconnecter = useCallback(async () => {
    const refresh = await session.refreshToken();
    if (refresh) await appeler(() => client.POST('/auth/logout', { body: { refreshToken: refresh } }));
    await session.enregistrer(null);
    setEtat({ statut: 'anonyme' });
  }, [session, client]);

  const valeur = useMemo(() => ({ etat, ouvrir, connecter, deconnecter }), [etat, ouvrir, connecter, deconnecter]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSession(): Valeur {
  const c = useContext(Contexte);
  if (!c) throw new Error('useSession hors de FournisseurSession');
  return c;
}
