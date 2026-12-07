import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const BOUCLIER = 'M60 18 L92 29 V56 C92 78 78 93 60 101 C42 93 28 78 28 56 V29 Z';
const MOITIE_DROITE = 'M60 18 L92 29 V56 C92 78 78 93 60 101 Z';
/** Logo Walloo24 : bouclier mi-orange + « walloo24 ». `clair` pour un fond bleu. */
export function Marque({ clair = false }) {
    return (_jsxs("span", { className: clair ? 'logo logo-clair' : 'logo', role: "img", "aria-label": "Walloo24", children: [_jsxs("svg", { className: "logo-bouclier", viewBox: "26 16 68 87", "aria-hidden": "true", focusable: "false", children: [_jsx("path", { d: BOUCLIER, fill: clair ? '#FFFFFF' : '#141C6B' }), _jsx("path", { d: MOITIE_DROITE, fill: "#F35A12" })] }), _jsxs("span", { "aria-hidden": "true", children: ["walloo", _jsx("span", { className: "logo-24", children: "24" })] })] }));
}
