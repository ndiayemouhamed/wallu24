import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Icone } from '../cadre/icones';
import { Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { useSession } from '../auth/SessionContexte';
import { horodatage, jour, nomAssure, STATUTS, TYPES } from './outils';
const FILTRES = [['', 'Tous'], ['ENVOYEE', 'À traiter'], ['EN_COURS', 'En cours'], ['CLOS', 'Clos']];
export function BadgeSinistre({ statut }) {
    return _jsx("span", { className: `badge ${STATUTS[statut].classe}`, children: STATUTS[statut].libelle });
}
/** Activité › Sinistres (maquette « BO · Sinistres ») : compteurs, recherche, filtre par statut. */
export function SinistresListe() {
    const { api } = useSession();
    const [params, setParams] = useSearchParams();
    const statut = (params.get('statut') ?? '');
    const q = params.get('q') ?? '';
    const page = Number(params.get('page') ?? 0) || 0;
    const [saisie, setSaisie] = useState(q);
    const changer = (m) => {
        const s = { statut, q, page: 0, ...m };
        const p = new URLSearchParams();
        if (s.statut)
            p.set('statut', s.statut);
        if (s.q)
            p.set('q', s.q);
        if (s.page)
            p.set('page', String(s.page));
        setParams(p, { replace: true });
    };
    useEffect(() => {
        const t = setTimeout(() => { if (saisie.trim() !== q)
            changer({ q: saisie.trim() }); }, 300);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saisie]);
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/sinistres', {
        params: { query: { statut: statut || undefined, q: q.length >= 2 ? q : undefined, page, taille: 20 } },
    })).data, JSON.stringify([statut, q, page]));
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("p", { className: "aide", children: "Activit\u00E9 \u00B7 Souscriptions" }), _jsx("h1", { className: "titre-page", children: "Sinistres" })] }) }), donnees && (_jsxs("dl", { className: "compteurs", children: [_jsxs("div", { children: [_jsx("dt", { children: "\u00C0 traiter" }), _jsx("dd", { className: "a-traiter", children: donnees.compteurs.envoyees })] }), _jsxs("div", { children: [_jsx("dt", { children: "En cours" }), _jsx("dd", { className: "en-cours", children: donnees.compteurs.enCours })] }), _jsxs("div", { children: [_jsx("dt", { children: "Clos" }), _jsx("dd", { className: "clos", children: donnees.compteurs.clos })] })] })), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un sinistre" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "N\u00B0 de sinistre ou immatriculation", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par statut", className: "segments", children: FILTRES.map(([v, l]) => _jsx("button", { type: "button", "aria-pressed": statut === v, onClick: () => changer({ statut: v }), children: l }, v)) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Sinistre" }), _jsx("th", { scope: "col", children: "Assur\u00E9" }), _jsx("th", { scope: "col", children: "V\u00E9hicule" }), _jsx("th", { scope: "col", children: "Type et date" }), _jsx("th", { scope: "col", children: "Lieu" }), _jsx("th", { scope: "col", className: "droite", children: "Photos" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((s) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/sinistres/${s.id}`, className: "lien-ligne", children: _jsxs("span", { className: "double", children: [_jsx("span", { className: "code", children: s.numero }), _jsxs("small", { children: ["D\u00E9clar\u00E9 le ", horodatage(s.declareLe)] })] }) }) }), _jsx("td", { children: _jsxs("span", { className: "double", children: [nomAssure(s), _jsx("small", { children: s.assure.telephone })] }) }), _jsx("td", { children: _jsxs("span", { className: "double", children: [_jsx("span", { className: "code", children: s.contrat.immatriculation }), _jsx("small", { children: s.contrat.compagnie.nom })] }) }), _jsx("td", { children: _jsxs("span", { className: "double", children: [TYPES[s.type], _jsxs("small", { children: [jour(s.date), " \u00B7 ", s.heure] })] }) }), _jsx("td", { children: s.lieu }), _jsx("td", { className: "droite chiffres", children: s.photos.length }), _jsx("td", { children: _jsx(BadgeSinistre, { statut: s.statut }) })] }, s.id))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucun sinistre ne correspond \u00E0 cette recherche." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (p) => changer({ page: p }) })] }));
}
