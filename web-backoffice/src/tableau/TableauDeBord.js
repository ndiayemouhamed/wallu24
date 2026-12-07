import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { useChargement } from '../commun/useListe';
import { montantFcfa } from '../tarifs/modeleRc';
const MOYENS = { WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', FREE_MONEY: 'Free Money', CARTE: 'Carte bancaire' };
/** Analyse et reporting (44ar) pour un opérateur ; la plateforme voit tout. */
export const voitTableau = (moi) => estPlateforme(moi) || (!!moi.operateurId && moi.permissions.includes('44ar'));
const jour = (decalage = 0) => {
    const d = new Date(Date.now() + decalage * 86_400_000);
    return d.toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
};
/** Tableau de bord (BO-T12) : ventes, contrats actifs, paiements du jour. */
export function TableauDeBord({ compact = false }) {
    const { api } = useSession();
    const [periode, setPeriode] = useState(30);
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/tableau-de-bord', {
        params: { query: { du: jour(-(periode - 1)), au: jour() } }
    })).data, String(periode));
    if (!donnees)
        return _jsx("p", { className: "aide", "aria-busy": chargement, children: "Chargement du tableau de bord\u2026" });
    const p = donnees.paiementsDuJour;
    const max = Math.max(1, ...donnees.parJour.map((j) => j.montant));
    const maxCie = Math.max(1, ...donnees.parCompagnie.map((c) => c.montant));
    return (_jsxs("section", { "aria-labelledby": "titre-tableau", className: "tableau-de-bord", children: [_jsxs("div", { className: "entete-page", children: [_jsx("h2", { id: "titre-tableau", className: compact ? 'titre-carte' : 'titre-page', children: "Tableau de bord" }), _jsx("div", { role: "group", "aria-label": "P\u00E9riode", className: "segments", children: [7, 30, 90].map((n) => _jsxs("button", { type: "button", "aria-pressed": periode === n, onClick: () => setPeriode(n), children: [n, " jours"] }, n)) })] }), _jsxs("div", { className: "indicateurs", children: [_jsxs("div", { className: "indicateur", children: [_jsxs("span", { children: ["Ventes sur ", periode, " jours"] }), _jsx("strong", { children: montantFcfa(donnees.ventes.montant) }), _jsxs("small", { children: [donnees.ventes.nombre, " contrat", donnees.ventes.nombre > 1 ? 's' : ''] })] }), _jsxs("div", { className: "indicateur", children: [_jsx("span", { children: "Ventes du jour" }), _jsx("strong", { children: montantFcfa(donnees.ventesDuJour.montant) }), _jsxs("small", { children: [donnees.ventesDuJour.nombre, " contrat", donnees.ventesDuJour.nombre > 1 ? 's' : ''] })] }), _jsxs("div", { className: "indicateur", children: [_jsx("span", { children: "Contrats actifs" }), _jsx("strong", { children: donnees.contratsActifs.toLocaleString('fr-FR') }), _jsx("small", { children: "aujourd'hui" })] }), _jsxs("div", { className: "indicateur", children: [_jsx("span", { children: "Paiements du jour" }), _jsxs("strong", { children: [p.confirmes, " / ", p.total] }), _jsxs("small", { children: ["confirm\u00E9s \u00B7 ", p.enAttente, " en attente \u00B7 ", p.echoues, " \u00E9chou\u00E9", p.echoues > 1 ? 's' : '', p.rembourses > 0 && ` · ${p.rembourses} remboursé${p.rembourses > 1 ? 's' : ''}`] })] })] }), _jsxs("div", { className: "deux-colonnes", children: [_jsxs("div", { className: "carte", children: [_jsx("h3", { className: "titre-carte", children: "Ventes par jour" }), donnees.parJour.length === 0 ? _jsx("p", { className: "aide", children: "Aucune vente sur la p\u00E9riode." }) : (_jsx("ul", { className: "barres", "aria-label": "Montant des ventes par jour", children: donnees.parJour.map((j) => (_jsxs("li", { children: [_jsx("span", { children: new Date(j.jour + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) }), _jsx("span", { className: "barre", children: _jsx("span", { style: { width: `${(j.montant / max) * 100}%` } }) }), _jsx("span", { className: "chiffres", children: montantFcfa(j.montant) })] }, j.jour))) }))] }), _jsxs("div", { className: "carte", children: [_jsx("h3", { className: "titre-carte", children: "Par compagnie" }), donnees.parCompagnie.length === 0 ? _jsx("p", { className: "aide", children: "Aucune vente sur la p\u00E9riode." }) : (_jsx("ul", { className: "barres", "aria-label": "Ventes par compagnie", children: donnees.parCompagnie.map((c) => (_jsxs("li", { children: [_jsx("span", { children: c.nom }), _jsx("span", { className: "barre", children: _jsx("span", { style: { width: `${(c.montant / maxCie) * 100}%` } }) }), _jsxs("span", { className: "chiffres", children: [montantFcfa(c.montant), " \u00B7 ", c.nombre] })] }, c.compagnie))) })), p.parMoyen.length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { className: "titre-carte", children: "Paiements du jour par moyen" }), _jsx("ul", { className: "liste-simple", children: p.parMoyen.map((m) => _jsxs("li", { children: [_jsx("span", { className: "ligne-libelle", children: MOYENS[m.moyen] ?? m.moyen }), _jsxs("span", { className: "chiffres", children: [m.nombre, " \u00B7 ", montantFcfa(m.montant)] })] }, m.moyen)) })] })] })] })] }));
}
