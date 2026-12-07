import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Link } from 'react-router-dom';
import { useSession, voitCatalogue, voitOrganisation } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { TableauDeBord, voitTableau } from '../tableau/TableauDeBord';
export function Accueil() {
    const { etat } = useSession();
    if (etat.statut !== 'connecte')
        return null;
    const org = voitOrganisation(etat.moi);
    const catalogue = voitCatalogue(etat.moi);
    return (_jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Bienvenue" }), voitTableau(etat.moi) && _jsx(TableauDeBord, { compact: true }), org ? (_jsxs("div", { className: "raccourcis", children: [_jsxs(Link, { to: "/operateurs", className: "raccourci", children: [_jsx(Icone, { nom: "batiment", taille: 28 }), _jsx("strong", { children: "Op\u00E9rateurs" }), _jsx("span", { children: "Liste, cr\u00E9ation, logo" })] }), _jsxs(Link, { to: "/reseaux", className: "raccourci", children: [_jsx(Icone, { nom: "reseau", taille: 28 }), _jsx("strong", { children: "R\u00E9seaux" }), _jsx("span", { children: "Points de vente et agents" })] }), catalogue && _jsxs(Link, { to: "/compagnies", className: "raccourci", children: [_jsx(Icone, { nom: "bouclier", taille: 28 }), _jsx("strong", { children: "Compagnies" }), _jsx("span", { children: "Fiches, logos, produits" })] }), catalogue && _jsxs(Link, { to: "/produits", className: "raccourci", children: [_jsx(Icone, { nom: "boite", taille: 28 }), _jsx("strong", { children: "Produits" }), _jsx("span", { children: "Cat\u00E9gories et garanties accord\u00E9es" })] })] })) : (_jsx("p", { className: "aide", children: "Votre compte n'est rattach\u00E9 \u00E0 aucun op\u00E9rateur : aucun \u00E9cran ne vous est encore ouvert." }))] }));
}
