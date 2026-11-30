import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export type Filtres = { q: string; statut: '' | 'ACTIF' | 'INACTIF'; tri: string; page: number; operateurId: string };

/** Filtres gardés dans l'URL (retour arrière, lien partageable) ; recherche différée de 300 ms. */
export function useFiltres(triParDefaut = 'nom,asc') {
  const [params, setParams] = useSearchParams();
  const filtres: Filtres = {
    q: params.get('q') ?? '',
    statut: (params.get('statut') ?? '') as Filtres['statut'],
    tri: params.get('tri') ?? triParDefaut,
    page: Number(params.get('page') ?? 0) || 0,
    operateurId: params.get('operateurId') ?? '',
  };
  const [saisie, setSaisie] = useState(filtres.q);

  function changer(modif: Partial<Filtres>) {
    const suivant = { ...filtres, page: 0, ...modif };
    const p = new URLSearchParams();
    if (suivant.q) p.set('q', suivant.q);
    if (suivant.statut) p.set('statut', suivant.statut);
    if (suivant.tri !== triParDefaut) p.set('tri', suivant.tri);
    if (suivant.page) p.set('page', String(suivant.page));
    if (suivant.operateurId) p.set('operateurId', suivant.operateurId);
    setParams(p, { replace: true });
  }

  useEffect(() => {
    const t = setTimeout(() => { if (saisie.trim() !== filtres.q) changer({ q: saisie.trim() }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saisie]);

  /** L'API demande 2 caractères au moins pour la recherche. */
  const q = filtres.q.length >= 2 ? filtres.q : undefined;
  return { filtres, q, saisie, setSaisie, changer };
}

/** Charge une page quand la clé change ; ignore une réponse arrivée après une plus récente. */
export function useChargement<T>(charger: () => Promise<T | undefined>, cle: string) {
  const [donnees, setDonnees] = useState<T | undefined>();
  const [chargement, setChargement] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let actif = true;
    setChargement(true);
    charger().then((d) => { if (actif) { setDonnees(d); setChargement(false); } });
    return () => { actif = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, version]);
  return { donnees, chargement, recharger: () => setVersion((v) => v + 1) };
}
