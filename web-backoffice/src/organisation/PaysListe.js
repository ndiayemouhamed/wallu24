import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut } from '../commun/composants';
import { useChargement } from '../commun/useListe';
/**
 * Onglet « Pays » : les pays proposés dans la liste déroulante de création des opérateurs
 * et des réseaux. Seul l'administrateur plateforme active ou désactive un pays.
 */
export function PaysListe() {
    const { api, etat } = useSession();
    const { donnees } = useChargement(async () => (await api.client.GET('/pays')).data, 'pays');
    const [modifies, setModifies] = useState({});
    const [enCours, setEnCours] = useState(null);
    const [erreur, setErreur] = useState(null);
    const [q, setQ] = useState('');
    const [statut, setStatut] = useState('');
    const modifiable = etat.statut === 'connecte' && estPlateforme(etat.moi);
    const tous = (donnees ?? []).map((p) => ({ ...p, actif: modifies[p.code] ?? p.actif }));
    const texte = q.trim().toLowerCase();
    const liste = tous.filter((p) => (!statut || (statut === 'ACTIF') === p.actif)
        && (!texte || p.libelle.toLowerCase().includes(texte) || p.code.toLowerCase().includes(texte)));
    const nbActifs = tous.filter((p) => p.actif).length;
    async function basculer(p) {
        setErreur(null);
        setEnCours(p.code);
        const rep = await api.client.PUT('/pays/{code}', { params: { path: { code: p.code } }, body: { actif: !p.actif } });
        setEnCours(null);
        if (rep.error) {
            setErreur(messageErreur(rep.error));
            return;
        }
        setModifies({ ...modifies, [p.code]: rep.data.actif });
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Pays" }), _jsxs("p", { className: "aide", children: ["Les pays actifs sont propos\u00E9s \u00E0 la cr\u00E9ation d'un op\u00E9rateur ou d'un r\u00E9seau.", donnees && ` ${nbActifs} actif${nbActifs > 1 ? 's' : ''} sur ${tous.length}.`] })] }) }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un pays" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Rechercher par nom ou code", value: q, onChange: (e) => setQ(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par statut", className: "segments", children: [['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']].map(([v, l]) => (_jsx("button", { type: "button", "aria-pressed": statut === v, onClick: () => setStatut(v), children: l }, v))) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": !donnees, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Pays" }), _jsx("th", { scope: "col", children: "Code" }), _jsx("th", { scope: "col", children: "Statut" }), modifiable && _jsx("th", { scope: "col", children: "Propos\u00E9" })] }) }), _jsx("tbody", { children: liste.map((p) => (_jsxs("tr", { children: [_jsx("td", { children: p.libelle }), _jsx("td", { className: "code", children: p.code }), _jsx("td", { children: _jsx(BadgeStatut, { statut: p.actif ? 'ACTIF' : 'INACTIF' }) }), modifiable && (_jsx("td", { children: _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: p.actif, disabled: enCours === p.code, onChange: () => basculer(p) }), _jsxs("span", { className: "visuellement-cache", children: ["Proposer ", p.libelle] })] }) }))] }, p.code))) })] }), donnees && liste.length === 0 && _jsx("p", { className: "vide", children: "Aucun pays ne correspond \u00E0 cette recherche." })] })] }));
}
