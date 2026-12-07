import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { BadgeStatut, Pagination } from '../commun/composants';
import { useChargement, useFiltres } from '../commun/useListe';
export const taux = (t) => `${t.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
/** Les opérateurs visibles (100 au plus : sélecteurs et libellés). */
export function useOperateurs() {
    const { api } = useSession();
    const [liste, setListe] = useState([]);
    useEffect(() => {
        api.client.GET('/operateurs', { params: { query: { taille: 100, tri: 'nom,asc' } } })
            .then(({ data }) => setListe(data?.contenu.map(({ id, nom }) => ({ id, nom })) ?? []));
    }, [api]);
    return liste;
}
export function ReseauxListe() {
    const { api, etat } = useSession();
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    const plateforme = !!moi && estPlateforme(moi);
    const peutCreer = !!moi && (plateforme || (!!moi.operateurId && moi.permissions.includes('37mc')));
    const operateurs = useOperateurs();
    const nomOperateur = (id) => operateurs.find((o) => o.id === id)?.nom ?? '';
    const { filtres, q, saisie, setSaisie, changer } = useFiltres();
    const cle = JSON.stringify([q, filtres.statut, filtres.tri, filtres.page, filtres.operateurId]);
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/reseaux', {
        params: { query: { q, statut: filtres.statut || undefined, tri: filtres.tri, page: filtres.page, taille: 20, operateurId: filtres.operateurId || undefined } },
    })).data, cle);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "R\u00E9seaux" }), _jsx("p", { className: "aide", children: "Les points de vente et agents rattach\u00E9s \u00E0 chaque op\u00E9rateur." })] }), peutCreer && _jsxs(Link, { to: "/reseaux/nouveau", className: "bouton principal", children: [_jsx(Icone, { nom: "plus" }), "Nouveau r\u00E9seau"] })] }), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un r\u00E9seau" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Rechercher par nom, code ou ville", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }), plateforme && (_jsxs("label", { className: "tri", children: ["Op\u00E9rateur", _jsxs("select", { value: filtres.operateurId, onChange: (e) => changer({ operateurId: e.target.value }), children: [_jsx("option", { value: "", children: "Tous" }), operateurs.map((o) => _jsx("option", { value: o.id, children: o.nom }, o.id))] })] })), _jsxs("label", { className: "tri", children: ["Statut", _jsxs("select", { value: filtres.statut, onChange: (e) => changer({ statut: e.target.value }), children: [_jsx("option", { value: "", children: "Tous" }), _jsx("option", { value: "ACTIF", children: "Actif" }), _jsx("option", { value: "INACTIF", children: "Inactif" })] })] })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "R\u00E9seau" }), _jsx("th", { scope: "col", children: "Op\u00E9rateur" }), _jsx("th", { scope: "col", children: "Ville" }), _jsx("th", { scope: "col", className: "droite", children: "R\u00E9mun\u00E9ration" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((r) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/reseaux/${r.id}`, className: "lien-ligne", children: _jsxs("span", { className: "double", children: [r.nom, _jsx("small", { className: "code", children: r.code })] }) }) }), _jsx("td", { children: nomOperateur(r.operateurId) }), _jsx("td", { children: r.ville }), _jsx("td", { className: "droite chiffres", children: taux(r.tauxRemuneration) }), _jsx("td", { children: _jsx(BadgeStatut, { statut: r.statut }) })] }, r.id))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucun r\u00E9seau ne correspond \u00E0 cette recherche." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (page) => changer({ page }) })] }));
}
