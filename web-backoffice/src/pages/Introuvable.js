import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from 'react-router-dom';
export function Introuvable() {
    return (_jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Page introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/", children: "Revenir \u00E0 l'accueil" }) })] }));
}
