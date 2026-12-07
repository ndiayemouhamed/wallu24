import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LIBELLES_PROFILS, useSession } from '../auth/SessionContexte';
import { Icone } from './icones';
import { Menu } from './Menu';
/** Mise en page des écrans connectés ; redirige vers la connexion sans session. */
export function Cadre() {
    const { etat, deconnecter } = useSession();
    const location = useLocation();
    const [menuOuvert, setMenuOuvert] = useState(false);
    if (etat.statut === 'chargement')
        return _jsx("p", { className: "chargement", role: "status", children: "Chargement\u2026" });
    if (etat.statut === 'deconnecte')
        return _jsx(Navigate, { to: "/connexion", replace: true, state: { depuis: location.pathname, raison: etat.raison } });
    const { moi } = etat;
    const nom = moi.login ?? moi.telephone ?? 'Compte';
    const profil = moi.profils.map((p) => LIBELLES_PROFILS[p] ?? p).join(', ');
    return (_jsxs("div", { className: menuOuvert ? 'cadre menu-ouvert' : 'cadre', children: [_jsx(Menu, { moi: moi, surNavigation: () => setMenuOuvert(false) }), _jsx("button", { type: "button", className: "voile", "aria-label": "Fermer le menu", tabIndex: -1, onClick: () => setMenuOuvert(false) }), _jsxs("div", { className: "cadre-droite", children: [_jsxs("header", { className: "entete", children: [_jsx("button", { type: "button", className: "bouton-menu", "aria-label": menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu', "aria-expanded": menuOuvert, onClick: () => setMenuOuvert(!menuOuvert), children: _jsx(Icone, { nom: "menu", taille: 22 }) }), _jsxs("div", { className: "utilisateur", children: [_jsx("span", { className: "avatar", "aria-hidden": "true", children: nom.slice(0, 2).toUpperCase() }), _jsxs("span", { children: [_jsx("strong", { children: nom }), _jsx("small", { children: profil })] })] }), _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => void deconnecter(), children: [_jsx(Icone, { nom: "sortie", taille: 18 }), "Se d\u00E9connecter"] })] }), _jsx("main", { className: "contenu", id: "contenu", children: _jsx(Outlet, {}) })] })] }));
}
