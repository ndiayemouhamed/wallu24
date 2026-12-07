import { useEffect, useState } from 'react';
const PAR_DEFAUT = [{ code: 'SN', libelle: 'Sénégal', actif: true }];
/**
 * Pays actifs, plus le pays actuel s'il a été désactivé depuis (une fiche existante le garde).
 */
export function usePaysProposes(client, actuel) {
    const [tous, setTous] = useState(null);
    useEffect(() => {
        let actif = true;
        client.GET('/pays').then(({ data }) => { if (actif && data)
            setTous(data); });
        return () => { actif = false; };
    }, [client]);
    const liste = (tous ?? PAR_DEFAUT).filter((p) => p.actif || p.code === actuel);
    if (actuel && !liste.some((p) => p.code === actuel))
        liste.push({ code: actuel, libelle: actuel, actif: false });
    return liste;
}
