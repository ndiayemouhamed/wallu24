import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { useSession } from '../auth/SessionContexte';
import { useChargement } from '../commun/useListe';
import { telecharger } from '../contrats/outils';
import { csvActivite, GraphiqueActivite } from './GraphiqueActivite';
import { jourDakar } from './outils';
/** Étapes de l'entonnoir, dans l'ordre du parcours de souscription de l'application. */
export const ETAPES = {
    simulation_commencee: 'Simulation commencée',
    vehicule_renseigne: 'Véhicule renseigné',
    simulation_lancee: 'Prix affichés',
    offre_choisie: 'Offre choisie',
    devis_cree: 'Devis créé',
    pieces_deposees: 'Pièces déposées',
    paiement_lance: 'Paiement lancé',
    paiement_reussi: 'Paiement réussi',
};
const PLATEFORMES = { android: 'Android', ios: 'iPhone', web: 'Web' };
const nombre = (n) => n.toLocaleString('fr-FR');
const pourcent = (n, total) => (total === 0 ? '—' : `${Math.round((n / total) * 100)} %`);
/** Part des sessions perdues entre deux étapes de l'entonnoir (null : première étape ou aucune session avant). */
export function abandon(avant, apres) {
    if (avant === undefined || avant <= 0)
        return null;
    return Math.max(0, Math.round(((avant - apres) / avant) * 100));
}
/** Statistiques d'usage : clients inscrits et actifs, appareils, entonnoir de souscription, écrans vus. */
export function Statistiques() {
    const { api } = useSession();
    const [periode, setPeriode] = useState(30);
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/statistiques', {
        params: { query: { du: jourDakar(-(periode - 1)), au: jourDakar() } }
    })).data, String(periode));
    const u = donnees?.utilisateurs;
    const premiere = donnees?.entonnoir[0]?.sessions ?? 0;
    const maxEtape = Math.max(1, ...(donnees?.entonnoir.map((e) => e.sessions) ?? [0]));
    const maxEcran = Math.max(1, ...(donnees?.ecrans.map((e) => e.vues) ?? [0]));
    return (_jsxs("section", { "aria-labelledby": "titre-statistiques", className: "tableau-de-bord", children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("p", { className: "aide", children: "Activit\u00E9 \u00B7 Statistiques" }), _jsx("h1", { id: "titre-statistiques", className: "titre-page", children: "Statistiques d'usage" })] }), _jsx("div", { role: "group", "aria-label": "P\u00E9riode", className: "segments", children: [7, 30, 90].map((n) => _jsxs("button", { type: "button", "aria-pressed": periode === n, onClick: () => setPeriode(n), children: [n, " jours"] }, n)) })] }), !donnees || !u ? _jsx("p", { className: "aide", "aria-busy": chargement, children: "Chargement des statistiques\u2026" }) : _jsxs(_Fragment, { children: [_jsxs("div", { className: "indicateurs", children: [_jsxs("div", { className: "indicateur", children: [_jsxs("span", { children: [_jsx("i", { className: "point-legende serie-connectes" }), "Utilisateurs connect\u00E9s"] }), _jsx("strong", { children: nombre(u.actifs) }), _jsxs("small", { children: ["clients connect\u00E9s sur ", periode, " jours"] })] }), _jsxs("div", { className: "indicateur", children: [_jsxs("span", { children: [_jsx("i", { className: "point-legende serie-visiteurs" }), "Visiteurs non connect\u00E9s"] }), _jsx("strong", { children: nombre(u.visiteurs) }), _jsx("small", { children: "ont utilis\u00E9 l'application sans se connecter" })] }), _jsxs("div", { className: "indicateur", children: [_jsxs("span", { children: [_jsx("i", { className: "point-legende serie-nouveaux" }), "Nouveaux inscrits"] }), _jsxs("strong", { children: ["+", nombre(u.nouveaux)] }), _jsxs("small", { children: [nombre(u.inscrits), " clients inscrits au total"] })] }), _jsxs("div", { className: "indicateur", children: [_jsx("span", { children: "Ouvertures de l'application" }), _jsx("strong", { children: nombre(u.sessions) }), _jsx("small", { children: Object.entries(donnees.parPlateforme).map(([p, n]) => `${PLATEFORMES[p] ?? p} ${nombre(n)}`).join(' · ') || `sur ${periode} jours` })] })] }), _jsxs("section", { className: "carte", "aria-labelledby": "titre-activite", children: [_jsxs("div", { className: "entete-carte", children: [_jsx("h2", { id: "titre-activite", className: "titre-carte", children: "Activit\u00E9 par jour" }), _jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => telecharger(new Blob([csvActivite(donnees.parJour)], { type: 'text/csv;charset=utf-8' }), `activite-${donnees.du}-${donnees.au}.csv`), children: "Exporter" })] }), _jsx(GraphiqueActivite, { jours: donnees.parJour }), _jsxs("details", { className: "detail-jours", children: [_jsx("summary", { children: "Voir le d\u00E9tail par jour" }), _jsx("div", { className: "tableau-cadre", children: _jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Jour" }), _jsx("th", { scope: "col", className: "droite", children: "Utilisateurs connect\u00E9s" }), _jsx("th", { scope: "col", className: "droite", children: "Visiteurs non connect\u00E9s" }), _jsx("th", { scope: "col", className: "droite", children: "Nouveaux inscrits" })] }) }), _jsx("tbody", { children: [...donnees.parJour].reverse().map((j) => (_jsxs("tr", { children: [_jsx("td", { children: new Date(j.jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) }), _jsx("td", { className: "droite chiffres", children: nombre(j.actifs) }), _jsx("td", { className: "droite chiffres", children: nombre(j.visiteurs) }), _jsx("td", { className: "droite chiffres", children: nombre(j.nouveaux) })] }, j.jour))) })] }) })] })] }), _jsxs("div", { className: "deux-colonnes", children: [_jsxs("div", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Parcours de souscription" }), _jsx("p", { className: "aide", children: "Sessions de l'application ayant atteint chaque \u00E9tape ; le pourcentage compare \u00E0 la premi\u00E8re \u00E9tape, \u00AB \u2212 \u00BB indique les abandons depuis l'\u00E9tape pr\u00E9c\u00E9dente." }), _jsx("ul", { className: "barres entonnoir", "aria-label": "Entonnoir de souscription", children: donnees.entonnoir.map((e, i) => {
                                            const perte = abandon(donnees.entonnoir[i - 1]?.sessions, e.sessions);
                                            return (_jsxs("li", { children: [_jsx("span", { children: ETAPES[e.etape] ?? e.etape }), _jsx("span", { className: "barre", children: _jsx("span", { style: { width: `${(e.sessions / maxEtape) * 100}%` } }) }), _jsxs("span", { className: "chiffres", children: [nombre(e.sessions), " \u00B7 ", pourcent(e.sessions, premiere), perte !== null && _jsxs("span", { className: "abandon", title: "Sessions perdues depuis l'\u00E9tape pr\u00E9c\u00E9dente", children: [" \u00B7 \u2212", perte, " %"] })] })] }, e.etape));
                                        }) })] }), _jsxs("div", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "\u00C9crans les plus vus" }), donnees.ecrans.length === 0 ? _jsx("p", { className: "aide", children: "Aucun \u00E9cran vu sur la p\u00E9riode." }) : (_jsx("ul", { className: "barres ecrans", "aria-label": "\u00C9crans les plus vus", children: donnees.ecrans.map((e) => (_jsxs("li", { children: [_jsx("span", { className: "code", children: e.ecran }), _jsx("span", { className: "barre", children: _jsx("span", { style: { width: `${(e.vues / maxEcran) * 100}%` } }) }), _jsxs("span", { className: "chiffres", children: [nombre(e.vues), " vues \u00B7 ", nombre(e.appareils), " app."] })] }, e.ecran))) }))] })] })] })] }));
}
