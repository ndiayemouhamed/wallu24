import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
const TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const MAX = 1024 * 1024;
const TYPES_COMPAGNIE = ['image/png', 'image/jpeg'];
/** Aperçu, dépôt et suppression du logo (O7). Le GET demande le jeton : l'image passe par un blob. */
export function Logo({ cible, modifiable }) {
    const { api } = useSession();
    const [url, setUrl] = useState(null);
    const [erreur, setErreur] = useState(null);
    const [message, setMessage] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const fichier = useRef(null);
    async function charger() {
        const params = { params: { path: { id: cible.id } }, parseAs: 'blob' };
        const { data } = cible.type === 'compagnies'
            ? await api.client.GET('/catalogue/compagnies/{code}/logo', { params: { path: { code: cible.id } }, parseAs: 'blob' })
            : cible.type === 'operateurs'
                ? await api.client.GET('/operateurs/{id}/logo', params)
                : await api.client.GET('/reseaux/{id}/logo', params);
        setUrl((ancien) => {
            if (ancien)
                URL.revokeObjectURL(ancien);
            return data ? URL.createObjectURL(data) : null;
        });
    }
    useEffect(() => {
        void charger();
        return () => setUrl((ancien) => { if (ancien)
            URL.revokeObjectURL(ancien); return null; });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cible.type, cible.id]);
    async function deposer(f) {
        setErreur(null);
        setMessage(null);
        const acceptes = cible.type === 'compagnies' ? TYPES_COMPAGNIE : TYPES;
        if (!acceptes.includes(f.type)) {
            setErreur(cible.type === 'compagnies' ? 'Format non accepté : PNG ou JPG.' : 'Format non accepté : PNG, JPG ou SVG.');
            return;
        }
        if (f.size > MAX) {
            setErreur('Fichier trop lourd : 1 Mo maximum.');
            return;
        }
        setEnvoi(true);
        const options = {
            params: { path: { id: cible.id } },
            body: f,
            bodySerializer: (b) => b,
            headers: { 'Content-Type': f.type },
        };
        const { error } = cible.type === 'compagnies'
            ? await api.client.PUT('/catalogue/compagnies/{code}/logo', { ...options, params: { path: { code: cible.id } } })
            : cible.type === 'operateurs'
                ? await api.client.PUT('/operateurs/{id}/logo', options)
                : await api.client.PUT('/reseaux/{id}/logo', options);
        setEnvoi(false);
        if (fichier.current)
            fichier.current.value = '';
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setMessage('Logo enregistré.');
        await charger();
    }
    async function supprimer() {
        setErreur(null);
        setMessage(null);
        const options = { params: { path: { id: cible.id } } };
        const { error } = cible.type === 'compagnies'
            ? await api.client.DELETE('/catalogue/compagnies/{code}/logo', { params: { path: { code: cible.id } } })
            : cible.type === 'operateurs'
                ? await api.client.DELETE('/operateurs/{id}/logo', options)
                : await api.client.DELETE('/reseaux/{id}/logo', options);
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setMessage('Logo supprimé.');
        await charger();
    }
    return (_jsxs("section", { className: "carte", "aria-labelledby": `logo-${cible.id}`, children: [_jsx("h2", { id: `logo-${cible.id}`, className: "titre-carte", children: "Logo" }), _jsxs("div", { className: "logo-zone", children: [_jsx("div", { className: "logo-apercu", children: url ? _jsx("img", { src: url, alt: "Logo actuel" }) : _jsx("span", { className: "aide", children: "Aucun logo" }) }), modifiable && (_jsxs("div", { className: "logo-actions", children: [_jsxs("label", { className: "depot", children: [_jsx(Icone, { nom: "envoi", taille: 28 }), _jsx("span", { className: "depot-titre", children: envoi ? 'Envoi…' : url ? 'Remplacer le logo' : 'Déposer un logo' }), _jsxs("span", { className: "aide", children: [cible.type === 'compagnies' ? 'PNG ou JPG' : 'PNG, JPG ou SVG', ", 1 Mo maximum"] }), _jsx("input", { ref: fichier, type: "file", accept: (cible.type === 'compagnies' ? TYPES_COMPAGNIE : TYPES).join(','), className: "visuellement-cache", disabled: envoi, onChange: (e) => { const f = e.target.files?.[0]; if (f)
                                            void deposer(f); } })] }), url && (_jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => void supprimer(), children: [_jsx(Icone, { nom: "corbeille", taille: 18 }), "Supprimer le logo"] }))] }))] }), erreur && _jsx(Alerte, { children: erreur }), message && _jsx(Alerte, { type: "succes", children: message })] }));
}
