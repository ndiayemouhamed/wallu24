import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Icone } from './icones';
import { Marque } from './Marque';
import { menuPour } from './menu';
const actif = (g, chemin) => g.entrees.some((e) => e.route && (chemin === e.route || chemin.startsWith(e.route + '/')));
/**
 * Menu latéral. Un groupe à une seule entrée devient un lien direct ; les autres s'ouvrent en
 * accordéon, avec un fil vertical qui relie leurs entrées. Le groupe de la page courante est
 * ouvert et mis en évidence.
 */
export function Menu({ moi, surNavigation }) {
    const { pathname } = useLocation();
    const sections = menuPour(moi);
    const [bascules, setBascules] = useState({});
    return (_jsxs("nav", { className: "menu", "aria-label": "Menu principal", children: [_jsxs("div", { className: "menu-marque", children: [_jsx(Marque, {}), _jsx("span", { className: "menu-espace", children: "Back office" })] }), _jsx("div", { className: "menu-defilement", children: sections.map((s) => (_jsxs("div", { className: "menu-section", children: [_jsx("h2", { className: "menu-titre", children: s.titre }), _jsx("ul", { className: "menu-groupes", children: s.groupes.map((g) => {
                                const courant = actif(g, pathname);
                                const seule = g.entrees.length === 1 ? g.entrees[0] : null;
                                if (seule?.route) {
                                    return (_jsx("li", { children: _jsxs(NavLink, { to: seule.route, className: "menu-groupe menu-direct", onClick: surNavigation, children: [_jsx("span", { className: "menu-icone", children: _jsx(Icone, { nom: g.icone }) }), _jsx("span", { className: "menu-libelle", children: g.libelle })] }) }, g.id));
                                }
                                const ouvert = bascules[g.id] ?? courant;
                                const zone = `menu-${g.id}`;
                                return (_jsxs("li", { children: [_jsxs("button", { type: "button", className: courant ? 'menu-groupe courant' : 'menu-groupe', "aria-expanded": ouvert, "aria-controls": zone, onClick: () => setBascules({ ...bascules, [g.id]: !ouvert }), children: [_jsx("span", { className: "menu-icone", children: _jsx(Icone, { nom: g.icone }) }), _jsx("span", { className: "menu-libelle", children: g.libelle }), _jsx("span", { className: ouvert ? 'chevron ouvert' : 'chevron', children: _jsx(Icone, { nom: "chevron", taille: 16 }) })] }), _jsx("ul", { id: zone, className: "menu-entrees", hidden: !ouvert, children: g.entrees.map((e) => (_jsx("li", { children: e.route ? (_jsx(NavLink, { to: e.route, className: "menu-lien", onClick: surNavigation, children: e.libelle })) : (_jsxs("span", { className: "menu-bientot", children: [e.libelle, _jsx("span", { className: "pastille", children: "bient\u00F4t" })] })) }, e.id))) })] }, g.id));
                            }) })] }, s.titre))) })] }));
}
