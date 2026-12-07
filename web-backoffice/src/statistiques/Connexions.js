import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { ACTIONS, CANAUX, heureDakar, jourDakar, RAISONS } from './outils';
const PERIODES = [['1', "Aujourd'hui"], ['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours']];
const RESULTATS = [['', 'Toutes'], ['SUCCES', 'Réussies'], ['ECHEC', 'Refusées']];
/** « Chrome · Windows », « Application · Android »… à partir de l'en-tête User-Agent. */
export function resumeNavigateur(ua) {
    if (!ua)
        return null;
    const systeme = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows'
        : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : null;
    const navigateur = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
        : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /okhttp|CFNetwork|Expo|Darwin/i.test(ua) ? 'Application' : null;
    const r = [navigateur, systeme].filter(Boolean).join(' · ');
    return r || ua.slice(0, 40);
}
const compte = (c) => c.compte ? (c.compte.login ?? c.compte.telephone ?? '—') : '—';
/** Journal des connexions : qui, quand, d'où, avec quel appareil ; répartition par heure. */
export function Connexions() {
    const { api } = useSession();
    const [params, setParams] = useSearchParams();
    const periode = params.get('periode') ?? '7';
    const resultat = (params.get('resultat') ?? '');
    const q = params.get('q') ?? '';
    const page = Number(params.get('page') ?? 0) || 0;
    const [saisie, setSaisie] = useState(q);
    const changer = (m) => {
        const s = { periode, resultat, q, page: 0, ...m };
        const p = new URLSearchParams();
        if (s.periode !== '7')
            p.set('periode', s.periode);
        if (s.resultat)
            p.set('resultat', s.resultat);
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
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/statistiques/connexions', {
        params: { query: { du: jourDakar(-(Number(periode) - 1)), au: jourDakar(), resultat: resultat || undefined,
                q: q.length >= 2 ? q : undefined, page, taille: 50 } },
    })).data, JSON.stringify([periode, resultat, q, page]));
    const s = donnees?.synthese;
    const maxHeure = Math.max(1, ...(s?.parHeure.map((h) => h.reussies + h.echouees) ?? [0]));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("p", { className: "aide", children: "Activit\u00E9 \u00B7 S\u00E9curit\u00E9" }), _jsx("h1", { className: "titre-page", children: "Journal des connexions" })] }), _jsx("div", { role: "group", "aria-label": "P\u00E9riode", className: "segments", children: PERIODES.map(([v, l]) => _jsx("button", { type: "button", "aria-pressed": periode === v, onClick: () => changer({ periode: v }), children: l }, v)) })] }), s && _jsxs(_Fragment, { children: [_jsxs("dl", { className: "compteurs", children: [_jsxs("div", { children: [_jsx("dt", { children: "Connexions r\u00E9ussies" }), _jsx("dd", { className: "clos", children: s.reussies.toLocaleString('fr-FR') })] }), _jsxs("div", { children: [_jsx("dt", { children: "Connexions refus\u00E9es" }), _jsx("dd", { className: "a-traiter", children: s.echouees.toLocaleString('fr-FR') })] }), _jsxs("div", { children: [_jsx("dt", { children: "Comptes bloqu\u00E9s" }), _jsx("dd", { children: s.blocages })] }), _jsxs("div", { children: [_jsx("dt", { children: "Comptes connect\u00E9s" }), _jsx("dd", { children: s.comptes.toLocaleString('fr-FR') })] })] }), _jsxs("section", { className: "carte large", "aria-labelledby": "titre-heures", children: [_jsx("h2", { id: "titre-heures", className: "titre-carte", children: "Connexions par heure (heure de Dakar)" }), _jsx("ol", { className: "histogramme", "aria-label": "Connexions par heure", children: s.parHeure.map((h) => (_jsxs("li", { title: `${h.heure} h : ${h.reussies} réussie(s), ${h.echouees} refusée(s)`, children: [_jsxs("span", { className: "colonne-barre", children: [_jsx("span", { className: "refusees", style: { height: `${(h.echouees / maxHeure) * 100}%` } }), _jsx("span", { className: "reussies", style: { height: `${(h.reussies / maxHeure) * 100}%` } })] }), _jsx("small", { children: h.heure % 3 === 0 ? `${h.heure} h` : '' })] }, h.heure))) }), _jsxs("p", { className: "legende", children: [_jsx("span", { className: "point-legende reussies" }), "R\u00E9ussies ", _jsx("span", { className: "point-legende refusees" }), "Refus\u00E9es"] })] })] }), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher une connexion" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Login, t\u00E9l\u00E9phone ou adresse IP", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par r\u00E9sultat", className: "segments", children: RESULTATS.map(([v, l]) => _jsx("button", { type: "button", "aria-pressed": resultat === v, onClick: () => changer({ resultat: v }), children: l }, v)) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Date et heure" }), _jsx("th", { scope: "col", children: "Compte" }), _jsx("th", { scope: "col", children: "\u00C9v\u00E9nement" }), _jsx("th", { scope: "col", children: "Canal" }), _jsx("th", { scope: "col", children: "Appareil" }), _jsx("th", { scope: "col", children: "Adresse IP" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((c, i) => (_jsxs("tr", { children: [_jsx("td", { className: "chiffres", children: heureDakar(c.le) }), _jsx("td", { children: _jsxs("span", { className: "double", children: [compte(c), _jsx("small", { children: c.compte ? (c.compte.client ? 'Client' : 'Back office') : 'Compte inconnu' })] }) }), _jsxs("td", { children: [_jsxs("span", { className: `badge ${c.resultat === 'SUCCES' ? 'actif' : 'a-traiter'}`, children: [ACTIONS[c.action] ?? c.action, c.resultat === 'ECHEC' && c.action === 'IAM.CONNEXION' ? ' refusée' : ''] }), c.raison && _jsx("small", { className: "aide bloc", children: RAISONS[c.raison] ?? c.raison })] }), _jsx("td", { children: c.canal ? (CANAUX[c.canal] ?? c.canal) : '—' }), _jsx("td", { children: _jsxs("span", { className: "double", children: [c.appareil ?? '—', _jsx("small", { title: c.navigateur ?? undefined, children: resumeNavigateur(c.navigateur) ?? '' })] }) }), _jsx("td", { className: "code", children: c.adresseIp ?? '—' })] }, `${c.le}-${i}`))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucune connexion sur cette p\u00E9riode." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (p) => changer({ page: p }) })] }));
}
