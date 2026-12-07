import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { horodatage } from '../sinistres/outils';
import { fcfa, moisRecents, MOYENS, nomAssure, STATUTS, telecharger } from './outils';
const FILTRES = [['', 'Tous'], ['ACTIF', 'Actifs'], ['EN_ATTENTE_PAIEMENT', 'En attente'], ['EXPIRE', 'Expirés'], ['ANNULE', 'Annulés']];
export function BadgeContrat({ statut }) {
    return _jsx("span", { className: `badge ${STATUTS[statut].classe}`, children: STATUTS[statut].libelle });
}
/** Activité › Contrats (maquette « BO · Contrats ») : période, chiffres, recherche, statut, export. */
export function ContratsListe() {
    const { api } = useSession();
    const [params, setParams] = useSearchParams();
    const mois = moisRecents();
    const periode = params.get('periode') ?? mois[0].valeur;
    const statut = (params.get('statut') ?? '');
    const q = params.get('q') ?? '';
    const page = Number(params.get('page') ?? 0) || 0;
    const [saisie, setSaisie] = useState(q);
    const [export_, setExport] = useState('');
    const choisi = mois.find((m) => m.valeur === periode);
    const filtres = { statut: statut || undefined, q: q.length >= 2 ? q : undefined, du: choisi?.du, au: choisi?.au };
    const changer = (m) => {
        const s = { periode, statut, q, page: 0, ...m };
        const p = new URLSearchParams();
        if (s.periode !== mois[0].valeur)
            p.set('periode', s.periode);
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
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/contrats', {
        params: { query: { ...filtres, page, taille: 20 } },
    })).data, JSON.stringify([periode, statut, q, page]));
    async function exporter() {
        setExport('encours');
        const { data } = await api.client.GET('/contrats/export', { params: { query: filtres }, parseAs: 'blob' });
        if (!data) {
            setExport('erreur');
            return;
        }
        telecharger(data, `contrats-${periode === 'tout' ? 'tous' : periode}.csv`);
        setExport('');
    }
    const s = donnees?.synthese;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("p", { className: "aide", children: "Activit\u00E9 \u00B7 Souscriptions" }), _jsx("h1", { className: "titre-page", children: "Contrats" })] }), _jsxs("div", { className: "actions-entete", children: [_jsxs("label", { children: [_jsx("span", { className: "visuellement-cache", children: "P\u00E9riode" }), _jsxs("select", { className: "selecteur", value: periode, onChange: (e) => changer({ periode: e.target.value }), children: [mois.map((m) => _jsx("option", { value: m.valeur, children: m.libelle }, m.valeur)), _jsx("option", { value: "tout", children: "Toutes les p\u00E9riodes" })] })] }), _jsx("button", { type: "button", className: "bouton secondaire", onClick: exporter, disabled: export_ === 'encours', children: export_ === 'encours' ? 'Export…' : 'Exporter' })] })] }), export_ === 'erreur' && _jsx(Alerte, { children: "L'export n'a pas abouti. R\u00E9essayez." }), s && (_jsxs("dl", { className: "compteurs", children: [_jsxs("div", { children: [_jsx("dt", { children: "Contrats actifs souscrits" }), _jsx("dd", { children: s.actifs })] }), _jsxs("div", { children: [_jsx("dt", { children: "Primes TTC encaiss\u00E9es" }), _jsx("dd", { children: fcfa(s.primesTtc) })] }), _jsxs("div", { children: [_jsx("dt", { children: "Frais d'op\u00E9ration" }), _jsx("dd", { children: fcfa(s.fraisOperation) })] }), _jsxs("div", { children: [_jsx("dt", { children: "Paiements en attente" }), _jsx("dd", { className: "a-traiter", children: s.enAttentePaiement })] })] })), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un contrat" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "N\u00B0 de contrat ou immatriculation", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par statut", className: "segments", children: FILTRES.map(([v, l]) => _jsx("button", { type: "button", "aria-pressed": statut === v, onClick: () => changer({ statut: v }), children: l }, v)) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Contrat" }), _jsx("th", { scope: "col", children: "Assur\u00E9" }), _jsx("th", { scope: "col", children: "Produit" }), _jsx("th", { scope: "col", children: "Vendu par" }), _jsx("th", { scope: "col", className: "droite", children: "Prime TTC" }), _jsx("th", { scope: "col", className: "droite", children: "Frais" }), _jsx("th", { scope: "col", children: "Paiement" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/contrats/${c.id}`, className: "lien-ligne", children: _jsxs("span", { className: "double", children: [_jsx("span", { className: "code", children: c.numero }), _jsx("small", { children: horodatage(c.creeLe) })] }) }) }), _jsx("td", { children: _jsxs("span", { className: "double", children: [nomAssure(c), _jsx("small", { className: "code", children: c.vehicule.immatriculation })] }) }), _jsx("td", { children: c.compagnie.nom }), _jsx("td", { children: c.reseau ? _jsxs("span", { className: "double", children: [c.reseau.nom, _jsx("small", { children: c.reseau.code })] }) : 'Application mobile' }), _jsx("td", { className: "droite chiffres", children: fcfa(c.primeTtc) }), _jsx("td", { className: "droite chiffres", children: fcfa(c.fraisOperation) }), _jsx("td", { children: c.paiement ? MOYENS[c.paiement.moyen] : '—' }), _jsx("td", { children: _jsx(BadgeContrat, { statut: c.statut }) })] }, c.id))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucun contrat ne correspond \u00E0 cette recherche." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (p) => changer({ page: p }) })] }));
}
