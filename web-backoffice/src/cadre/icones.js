import { jsx as _jsx } from "react/jsx-runtime";
/** Pictogrammes au trait (24 × 24), décoratifs : le libellé voisin porte le sens. */
const TRACES = {
    batiment: 'M3.5 20.5h17M5.5 20.5V8l6.5-4.5L18.5 8v12.5M9.5 20.5v-5h5v5',
    reseau: 'M12 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM5.5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm13 0a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM10.8 7.7 6.7 16.3M13.2 7.7l4.1 8.6M8 18h8',
    bouclier: 'M12 3.5 5 6v5.5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-2.5ZM9 12l2 2 4-4',
    mallette: 'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16',
    personne: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20.5c1.2-3.5 4-5 7.5-5s6.3 1.5 7.5 5',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3Z',
    grille: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    graphique: 'M4 20.5h16M7 17v-5M12 17V6M17 17v-8',
    calques: 'M12 3.5 3 8l9 4.5L21 8l-9-4.5ZM3 12.5 12 17l9-4.5M3 16.5 12 21l9-4.5',
    boite: 'M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4v-9ZM3.5 7.5 12 11.5l8.5-4M12 11.5v9',
    contrat: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M9.5 12h6M9.5 15.5h6',
    chevron: 'M9 6l6 6-6 6',
    oeil: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    alerte: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5V13M12 16.5v.01',
    sortie: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    coche: 'M5 12.5 10 17l9-10',
    plus: 'M12 5v14M5 12h14',
    loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
    retour: 'M15 6l-6 6 6 6',
    envoi: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15',
    corbeille: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};
export function Icone({ nom, taille = 20 }) {
    return (_jsx("svg", { width: taille, height: taille, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: TRACES[nom] }) }));
}
