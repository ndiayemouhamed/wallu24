import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId } from 'react';
import { Icone } from '../cadre/icones';
/** Champ de saisie avec libellé, aide et erreur reliées pour les lecteurs d'écran. */
export function Champ({ libelle, erreur, aide, obligatoire, large, ...input }) {
    const id = useId();
    const decrit = [aide && `${id}-aide`, erreur && `${id}-err`].filter(Boolean).join(' ') || undefined;
    return (_jsxs("div", { className: large ? 'champ pleine-largeur' : 'champ', children: [_jsxs("label", { htmlFor: id, children: [libelle, obligatoire && _jsx("span", { "aria-hidden": "true", children: " *" })] }), _jsx("input", { id: id, ...input, required: obligatoire, "aria-invalid": erreur ? true : undefined, "aria-describedby": decrit, className: erreur ? 'invalide' : undefined }), aide && _jsx("span", { id: `${id}-aide`, className: "aide-champ", children: aide }), erreur && _jsx("span", { id: `${id}-err`, className: "erreur-champ", children: erreur })] }));
}
export function Liste({ libelle, erreur, obligatoire, children, ...select }) {
    const id = useId();
    return (_jsxs("div", { className: "champ", children: [_jsxs("label", { htmlFor: id, children: [libelle, obligatoire && _jsx("span", { "aria-hidden": "true", children: " *" })] }), _jsx("select", { id: id, ...select, required: obligatoire, "aria-invalid": erreur ? true : undefined, "aria-describedby": erreur ? `${id}-err` : undefined, children: children }), erreur && _jsx("span", { id: `${id}-err`, className: "erreur-champ", children: erreur })] }));
}
export function Alerte({ children, type = 'erreur' }) {
    return (_jsxs("div", { role: type === 'erreur' ? 'alert' : 'status', className: type === 'erreur' ? 'alerte' : 'alerte succes', children: [_jsx(Icone, { nom: type === 'erreur' ? 'alerte' : 'coche' }), _jsx("span", { children: children })] }));
}
export function BadgeStatut({ statut }) {
    return _jsx("span", { className: statut === 'ACTIF' ? 'badge actif' : 'badge inactif', children: statut === 'ACTIF' ? 'Actif' : 'Inactif' });
}
export function Pagination({ page, totalPages, total, surPage }) {
    return (_jsxs("nav", { className: "pagination", "aria-label": "Pagination", children: [_jsxs("span", { children: [total, " r\u00E9sultat", total > 1 ? 's' : '', " \u00B7 page ", totalPages === 0 ? 0 : page + 1, " sur ", totalPages] }), _jsxs("span", { className: "pagination-boutons", children: [_jsx("button", { type: "button", className: "bouton secondaire petit", disabled: page <= 0, onClick: () => surPage(page - 1), children: "Pr\u00E9c\u00E9dent" }), _jsx("button", { type: "button", className: "bouton secondaire petit", disabled: page + 1 >= totalPages, onClick: () => surPage(page + 1), children: "Suivant" })] })] }));
}
export function Initiales({ nom }) {
    const lettres = nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase();
    return _jsx("span", { className: "initiales", "aria-hidden": "true", children: lettres });
}
export function Carte({ titre, children }) {
    return _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: titre }), children] });
}
export function Definitions({ lignes }) {
    return _jsx("dl", { className: "definitions", children: lignes.map(([a, b]) => _jsxs("div", { children: [_jsx("dt", { children: a }), _jsx("dd", { children: b })] }, a)) });
}
