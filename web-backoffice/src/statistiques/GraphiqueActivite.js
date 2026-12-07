import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
const L = 760;
const H_COURBES = 200;
const H_BARRES = 56;
const ECART = 28;
const MARGE = { gauche: 40, droite: 12, haut: 12, bas: 24 };
const H = MARGE.haut + H_COURBES + ECART + H_BARRES + MARGE.bas;
export const SERIES = [
    { cle: 'actifs', libelle: 'Utilisateurs connectés', classe: 'serie-connectes' },
    { cle: 'visiteurs', libelle: 'Visiteurs non connectés', classe: 'serie-visiteurs' },
];
/** Graduation « ronde » au-dessus du maximum : 0, 25, 50, 75, 100… */
export function graduations(max, n = 4) {
    const brut = Math.max(1, max) / n;
    const p = 10 ** Math.floor(Math.log10(brut));
    const pas = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= brut) ?? brut;
    return Array.from({ length: n + 1 }, (_, i) => Math.round(i * pas * 100) / 100);
}
const jourCourt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const jourLong = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
/**
 * Activité par jour : utilisateurs connectés et visiteurs non connectés en courbes, nouveaux
 * inscrits en barres dessous (leurs valeurs, bien plus petites, seraient écrasées sur le même axe).
 * Le survol (souris ou clavier) donne les chiffres du jour.
 */
export function GraphiqueActivite({ jours }) {
    const [survol, setSurvol] = useState(null);
    if (jours.length === 0)
        return _jsx("p", { className: "aide", children: "Aucune donn\u00E9e sur la p\u00E9riode." });
    const largeur = L - MARGE.gauche - MARGE.droite;
    const pasX = jours.length > 1 ? largeur / (jours.length - 1) : 0;
    const x = (i) => MARGE.gauche + (jours.length > 1 ? i * pasX : largeur / 2);
    const ticks = graduations(Math.max(...jours.map((j) => Math.max(j.actifs, j.visiteurs))));
    const maxY = ticks[ticks.length - 1];
    const y = (v) => MARGE.haut + H_COURBES - (v / maxY) * H_COURBES;
    const maxNouveaux = Math.max(1, ...jours.map((j) => j.nouveaux));
    const hautBarres = MARGE.haut + H_COURBES + ECART;
    const largeurBarre = Math.max(2, Math.min(18, (largeur / jours.length) * 0.6));
    const tousLes = Math.ceil(jours.length / 8);
    const chemin = (cle) => jours.map((j, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(j[cle]).toFixed(1)}`).join(' ');
    const aire = (cle) => `${chemin(cle)} L${x(jours.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
    const j = survol === null ? null : jours[survol];
    return (_jsxs("figure", { className: "graphique", children: [_jsxs("ul", { className: "graphique-legende", children: [SERIES.map((s) => _jsxs("li", { children: [_jsx("span", { className: `point-legende ${s.classe}` }), s.libelle] }, s.cle)), _jsxs("li", { children: [_jsx("span", { className: "point-legende serie-nouveaux" }), "Nouveaux inscrits"] })] }), _jsxs("div", { className: "graphique-zone", children: [_jsxs("svg", { viewBox: `0 0 ${L} ${H}`, role: "img", "aria-label": "Activit\u00E9 par jour : utilisateurs connect\u00E9s, visiteurs non connect\u00E9s et nouveaux inscrits", onMouseLeave: () => setSurvol(null), children: [ticks.map((t) => (_jsxs("g", { className: "grille", children: [_jsx("line", { x1: MARGE.gauche, x2: L - MARGE.droite, y1: y(t), y2: y(t) }), _jsx("text", { x: MARGE.gauche - 8, y: y(t) + 4, textAnchor: "end", children: t.toLocaleString('fr-FR') })] }, t))), _jsx("path", { d: aire('actifs'), className: "aire serie-connectes" }), SERIES.map((s) => _jsx("path", { d: chemin(s.cle), className: `courbe ${s.classe}` }, s.cle)), _jsx("text", { x: MARGE.gauche - 8, y: hautBarres + 10, textAnchor: "end", className: "grille-texte", children: maxNouveaux }), _jsx("line", { x1: MARGE.gauche, x2: L - MARGE.droite, y1: hautBarres + H_BARRES, y2: hautBarres + H_BARRES, className: "axe" }), jours.map((d, i) => {
                                const h = (d.nouveaux / maxNouveaux) * H_BARRES;
                                return _jsx("rect", { className: "barre-nouveaux", x: x(i) - largeurBarre / 2, y: hautBarres + H_BARRES - h, width: largeurBarre, height: h, rx: 2 }, d.jour);
                            }), jours.map((d, i) => ((i % tousLes === 0 && jours.length - 1 - i >= tousLes / 2) || i === jours.length - 1) && (_jsx("text", { x: x(i), y: H - 6, textAnchor: "middle", className: "grille-texte", children: jourCourt(d.jour) }, `x-${d.jour}`))), j && survol !== null && _jsxs(_Fragment, { children: [_jsx("line", { x1: x(survol), x2: x(survol), y1: MARGE.haut, y2: hautBarres + H_BARRES, className: "repere" }), SERIES.map((s) => _jsx("circle", { cx: x(survol), cy: y(j[s.cle]), r: 4.5, className: `point ${s.classe}` }, s.cle))] }), jours.map((d, i) => (_jsx("rect", { x: x(i) - (pasX || largeur) / 2, y: 0, width: pasX || largeur, height: H, fill: "transparent", onMouseEnter: () => setSurvol(i) }, `z-${d.jour}`)))] }), j && survol !== null && (_jsxs("div", { className: survol > jours.length / 2 ? 'infobulle a-gauche' : 'infobulle', style: { left: `${(x(survol) / L) * 100}%` }, role: "status", children: [_jsx("strong", { children: jourLong(j.jour) }), _jsxs("span", { children: [_jsx("i", { className: "point-legende serie-connectes" }), "Connect\u00E9s ", _jsx("b", { children: j.actifs.toLocaleString('fr-FR') })] }), _jsxs("span", { children: [_jsx("i", { className: "point-legende serie-visiteurs" }), "Visiteurs ", _jsx("b", { children: j.visiteurs.toLocaleString('fr-FR') })] }), _jsxs("span", { children: [_jsx("i", { className: "point-legende serie-nouveaux" }), "Nouveaux inscrits ", _jsx("b", { children: j.nouveaux.toLocaleString('fr-FR') })] })] }))] })] }));
}
/** CSV de l'activité par jour (séparateur « ; », BOM pour Excel). */
export function csvActivite(jours) {
    const lignes = jours.map((j) => [j.jour, j.actifs, j.visiteurs, j.nouveaux].join(';'));
    return '﻿' + ['Jour;Utilisateurs connectés;Visiteurs non connectés;Nouveaux inscrits', ...lignes].join('\r\n') + '\r\n';
}
