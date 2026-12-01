import { useCallback, useEffect, useMemo, useState } from 'react';
import { appeler, type Panne } from '../api/client';
import { useApi } from '../api/ContexteApi';
import { useSimulation } from './ContexteSimulation';
import type { Requete, Resultat } from './offres';
import { useJournal } from '../suivi/ContexteJournal';

export type Etat = { resultats: Record<string, Resultat | undefined>; panne: Panne | null; chargement: boolean };

/**
 * Calcule plusieurs simulations en parallèle (une par formule), avec le cache de la session.
 * La première panne rencontrée est remontée telle quelle (écrans d'erreur V3).
 */
export function useTarifs(requetes: Record<string, Requete>): Etat & { recharger: () => void } {
  const api = useApi();
  const { cache } = useSimulation();
  const noter = useJournal();
  const cles = useMemo(() => Object.fromEntries(Object.entries(requetes).map(([k, r]) => [k, JSON.stringify(r)])), [requetes]);
  const signature = JSON.stringify(cles);
  const lire = useCallback(() => Object.fromEntries(Object.entries(cles).map(([k, c]) => [k, cache.get(c)])), [cles, cache]);
  const [etat, setEtat] = useState<Etat>(() => ({ resultats: lire(), panne: null, chargement: false }));
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    const manquantes = Object.entries(cles).filter(([, c]) => !cache.has(c));
    setEtat({ resultats: lire(), panne: null, chargement: manquantes.length > 0 });
    if (!manquantes.length) return;
    Promise.all(manquantes.map(async ([, c]) => {
      const r = await appeler(() => api.POST('/simulations/auto', { body: JSON.parse(c) as Requete }));
      if (r.ok) cache.set(c, r.donnees);
      return r;
    })).then((reponses) => {
      const echec = reponses.find((r) => !r.ok);
      if (!echec) noter('simulation_lancee', { formules: manquantes.length });
      if (!actif) return;
      setEtat({ resultats: lire(), panne: echec && !echec.ok ? echec.panne : null, chargement: false });
    });
    return () => { actif = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, essai]);

  return { ...etat, recharger: () => setEssai((n) => n + 1) };
}
