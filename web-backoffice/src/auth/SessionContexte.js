import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
const Ctx = createContext(null);
export function FournisseurSession({ api, children }) {
    const [etat, setEtat] = useState({ statut: 'chargement' });
    const chargerMoi = useCallback(async () => {
        const { data } = await api.client.GET('/me');
        if (data)
            setEtat({ statut: 'connecte', moi: data });
        return !!data;
    }, [api]);
    // Reprise après rechargement de la page, si un refresh token est gardé dans l'onglet.
    useEffect(() => {
        let actif = true;
        (async () => {
            const ok = api.session.refreshToken() && (await api.session.rafraichir()) && (await chargerMoi());
            if (actif && !ok)
                setEtat({ statut: 'deconnecte' });
        })();
        const fin = api.session.surPerte(() => setEtat({ statut: 'deconnecte', raison: 'expiree' }));
        return () => {
            actif = false;
            fin();
        };
    }, [api, chargerMoi]);
    const connecter = useCallback(async (login, motDePasse) => {
        const { data, error, response } = await api.client.POST('/auth/login', {
            body: { type: 'LOGIN_MOT_DE_PASSE', login, motDePasse, appareil: 'Back office web' },
        });
        if (!data)
            return error ?? { code: 'ERREUR_INTERNE', status: response.status };
        api.session.enregistrer(data);
        return (await chargerMoi()) ? null : { code: 'ERREUR_INTERNE', status: 500 };
    }, [api, chargerMoi]);
    const deconnecter = useCallback(async () => {
        const refreshToken = api.session.refreshToken();
        api.session.enregistrer(null);
        setEtat({ statut: 'deconnecte' });
        if (refreshToken)
            await api.client.POST('/auth/logout', { body: { refreshToken } });
    }, [api]);
    const valeur = useMemo(() => ({ etat, api, connecter, deconnecter }), [etat, api, connecter, deconnecter]);
    return _jsx(Ctx.Provider, { value: valeur, children: children });
}
export function useSession() {
    const c = useContext(Ctx);
    if (!c)
        throw new Error('useSession hors de FournisseurSession');
    return c;
}
/** Libellés des profils (docs/rbac/profiles.json). */
export const LIBELLES_PROFILS = {
    ADMIN_PLATEFORME: 'Administrateur plateforme',
    ADMIN_OPERATEUR: 'Administrateur opérateur',
    GESTIONNAIRE_OPERATEUR: 'Gestionnaire opérateur',
    ADMIN: 'Administrateur',
    MANAGER_RESEAU: 'Manager réseau',
    GERANT: 'Gérant',
    VENDEUR: 'Vendeur',
    PRESTATAIRE: 'Prestataire',
    CLIENT: 'Client',
};
export const estPlateforme = (moi) => moi.profils.includes('ADMIN_PLATEFORME');
/** Voit des opérateurs et des réseaux : la plateforme, ou un compte rattaché à un opérateur. */
export const voitOrganisation = (moi) => estPlateforme(moi) || !!moi.operateurId;
/** Permission (docs/rbac) ; la plateforme les a toutes. */
export const peut = (moi, permission) => estPlateforme(moi) || moi.permissions.includes(permission);
/** Catalogue (BO-T2) : compagnies 48ac, générique 38mca, produits 38ms. */
export const PERMISSIONS_CATALOGUE = { compagnies: '48ac', generique: '38mca', produits: '38ms' };
export const voitCatalogue = (moi) => Object.values(PERMISSIONS_CATALOGUE).some((p) => peut(moi, p));
/** Paramètres de la souscription (BO-T6) : lecture avec 36a, 36mr, 38ms ou 48ac. */
export const voitParametres = (moi) => ['36a', '36mr', '38ms', '48ac'].some((p) => peut(moi, p));
/** Utilisateurs du back office (BO-T10) : 48au, dans son opérateur ; clients (BO-T9) : plateforme. */
export const voitUtilisateurs = (moi) => estPlateforme(moi) || (!!moi.operateurId && moi.permissions.includes('48au'));
export const voitClients = (moi) => estPlateforme(moi);
