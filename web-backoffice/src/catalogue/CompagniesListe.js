import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { BadgeStatut, Initiales } from '../commun/composants';
import { useChargement } from '../commun/useListe';
/** Compagnies d'assurance (BO-T2) : toutes, actives ou non ; filtre et recherche locaux (liste courte). */
export function CompagniesListe() {
    const { api, etat } = useSession();
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/catalogue/compagnies')).data, 'compagnies');
    const [q, setQ] = useState('');
    const [statut, setStatut] = useState('');
    const creation = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.compagnies);
    const texte = q.trim().toLowerCase();
    const liste = (donnees ?? []).filter((c) => (!statut || (statut === 'ACTIF') === c.actif)
        && (!texte || c.nom.toLowerCase().includes(texte) || c.code.toLowerCase().includes(texte)));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Compagnies d'assurance" }), donnees && _jsxs("p", { className: "aide", children: [donnees.length, " compagnie", donnees.length > 1 ? 's' : ''] })] }), creation && _jsxs(Link, { to: "/compagnies/nouvelle", className: "bouton principal", children: [_jsx(Icone, { nom: "plus" }), "Nouvelle compagnie"] })] }), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher une compagnie" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Rechercher par nom ou code", value: q, onChange: (e) => setQ(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par statut", className: "segments", children: [['', 'Toutes'], ['ACTIF', 'Actives'], ['INACTIF', 'Inactives']].map(([v, l]) => (_jsx("button", { type: "button", "aria-pressed": statut === v, onClick: () => setStatut(v), children: l }, v))) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Compagnie" }), _jsx("th", { scope: "col", children: "Code" }), _jsx("th", { scope: "col", children: "T\u00E9l\u00E9phone" }), _jsx("th", { scope: "col", className: "droite", children: "Produits actifs" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: liste.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: _jsxs(Link, { to: `/compagnies/${c.code}`, className: "lien-ligne", children: [_jsx(Initiales, { nom: c.nom }), c.nom] }) }), _jsx("td", { className: "code", children: c.code }), _jsx("td", { children: c.telephone ?? '—' }), _jsx("td", { className: "droite chiffres", children: c.nombreProduitsActifs }), _jsx("td", { children: _jsx(BadgeStatut, { statut: c.actif ? 'ACTIF' : 'INACTIF' }) })] }, c.code))) })] }), donnees && liste.length === 0 && _jsx("p", { className: "vide", children: "Aucune compagnie ne correspond \u00E0 cette recherche." })] })] }));
}
