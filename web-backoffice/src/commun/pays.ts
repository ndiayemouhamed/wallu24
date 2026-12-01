import { useEffect, useState } from 'react';
import type { ClientApi } from '../api/client';

/** Pays de la liste déroulante : ceux activés dans l'onglet « Pays » (Sénégal par défaut). */
export type OptionPays = { code: string; libelle: string; actif: boolean };
const PAR_DEFAUT: OptionPays[] = [{ code: 'SN', libelle: 'Sénégal', actif: true }];

/**
 * Pays actifs, plus le pays actuel s'il a été désactivé depuis (une fiche existante le garde).
 */
export function usePaysProposes(client: ClientApi, actuel?: string): OptionPays[] {
  const [tous, setTous] = useState<OptionPays[] | null>(null);
  useEffect(() => {
    let actif = true;
    client.GET('/pays').then(({ data }) => { if (actif && data) setTous(data); });
    return () => { actif = false; };
  }, [client]);
  const liste = (tous ?? PAR_DEFAUT).filter((p) => p.actif || p.code === actuel);
  if (actuel && !liste.some((p) => p.code === actuel)) liste.push({ code: actuel, libelle: actuel, actif: false });
  return liste;
}
