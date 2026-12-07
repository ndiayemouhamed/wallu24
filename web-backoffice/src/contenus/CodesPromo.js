import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
const VIDE = () => ({ code: '', libelle: '', pourcentage: '10', debut: aujourdhui(), fin: aujourdhui(), max: '', actif: true });
export function verifierCode(s) {
    const e = {};
    if (!/^[A-Za-z0-9-]{3,30}$/.test(s.code.trim()))
        e.code = '3 à 30 lettres, chiffres ou tirets.';
    if (!s.libelle.trim())
        e.libelle = 'Obligatoire.';
    if (!/^\d{1,3}$/.test(s.pourcentage) || Number(s.pourcentage) < 1 || Number(s.pourcentage) > 100)
        e.pourcentage = 'De 1 à 100.';
    if (!s.debut)
        e.debut = 'Obligatoire.';
    if (!s.fin)
        e.fin = 'Obligatoire.';
    else if (s.debut && s.fin < s.debut)
        e.fin = 'Au plus tôt le jour de début.';
    if (s.max && (!/^\d+$/.test(s.max) || Number(s.max) < 1))
        e.max = 'Nombre entier, ou vide pour ne pas plafonner.';
    return e;
}
/**
 * Codes promo (décisions du 02/12/2026) : un pourcentage des frais d'opération de Walloo24, valable
 * entre deux dates, une utilisation par client, plafond total facultatif, pas de cumul. Et la récompense
 * du parrainage.
 */
export function CodesPromo() {
    const { api } = useSession();
    const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/contenus/codes-promo')).data, 'codes-promo');
    const [edition, setEdition] = useState(null);
    const [message, setMessage] = useState(null);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Codes promo" }), _jsx("p", { className: "aide", children: "R\u00E9duction en % des frais d'op\u00E9ration de Walloo24 (jamais de la prime). Une fois par client, un seul code par paiement : le plus avantageux." })] }), edition === null && _jsxs("button", { type: "button", className: "bouton principal", onClick: () => { setMessage(null); setEdition('nouveau'); }, children: [_jsx(Icone, { nom: "plus" }), "Nouveau code"] })] }), message && _jsx(Alerte, { type: "succes", children: message }), edition !== null && _jsx(Formulaire, { code: edition === 'nouveau' ? null : edition, surFermer: (texte) => { setEdition(null); if (texte) {
                    setMessage(texte);
                    recharger();
                } } }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Code" }), _jsx("th", { scope: "col", children: "R\u00E9duction" }), _jsx("th", { scope: "col", children: "P\u00E9riode" }), _jsx("th", { scope: "col", children: "Utilisations" }), _jsx("th", { scope: "col", children: "Statut" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Actions" }) })] }) }), _jsx("tbody", { children: donnees?.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: _jsxs("span", { className: "double", children: [c.code, _jsx("small", { children: c.libelle })] }) }), _jsxs("td", { className: "chiffres", children: ["-", c.pourcentage, " %"] }), _jsxs("td", { children: [dateCourte(c.debut), " \u2192 ", dateCourte(c.fin)] }), _jsxs("td", { className: "chiffres", children: [c.utilisations, c.maxUtilisations ? ` / ${c.maxUtilisations}` : '', _jsxs("small", { className: "aide", children: [" (", c.ajouts, " ajouts)"] })] }), _jsx("td", { children: !c.actif ? _jsx("span", { className: "badge inactif", children: "D\u00E9sactiv\u00E9" }) : c.fin < aujourdhui() ? _jsx("span", { className: "badge inactif", children: "Expir\u00E9" })
                                                : c.debut > aujourdhui() ? _jsx("span", { className: "badge brouillon", children: "Programm\u00E9" })
                                                    : c.maxUtilisations && c.utilisations >= c.maxUtilisations ? _jsx("span", { className: "badge inactif", children: "\u00C9puis\u00E9" })
                                                        : _jsx("span", { className: "badge actif", children: "En cours" }) }), _jsx("td", { className: "actions-ligne", children: _jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => { setMessage(null); setEdition(c); }, children: "Modifier" }) })] }, c.code))) })] }), donnees && donnees.length === 0 && _jsx("p", { className: "vide", children: "Aucun code promo." })] }), _jsx(ReglagesParrainage, {})] }));
}
function Formulaire({ code, surFermer }) {
    const { api } = useSession();
    const [s, setS] = useState(code ? { code: code.code, libelle: code.libelle, pourcentage: String(code.pourcentage), debut: code.debut, fin: code.fin,
        max: code.maxUtilisations ? String(code.maxUtilisations) : '', actif: code.actif } : VIDE());
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const maj = (k) => (e) => setS({ ...s, [k]: e.target.value });
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        const e = verifierCode(s);
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const corps = { code: s.code.trim().toUpperCase(), libelle: s.libelle.trim(), pourcentage: Number(s.pourcentage), debut: s.debut, fin: s.fin,
            maxUtilisations: s.max ? Number(s.max) : null, actif: s.actif, version: code?.version };
        const rep = code
            ? await api.client.PUT('/contenus/codes-promo/{code}', { params: { path: { code: code.code } }, body: corps })
            : await api.client.POST('/contenus/codes-promo', { body: corps });
        if (rep.error) {
            setErreurs(erreursParChamp(rep.error));
            setErreur(messageErreur(rep.error));
            return;
        }
        surFermer(code ? 'Code modifié.' : `Code ${corps.code} créé.`);
    }
    return (_jsxs("form", { className: "carte", onSubmit: enregistrer, noValidate: true, "aria-label": code ? 'Modifier le code' : 'Nouveau code', children: [_jsx("h2", { className: "titre-carte", children: code ? `Modifier ${code.code}` : 'Nouveau code promo' }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Code", obligatoire: true, value: s.code, onChange: (e) => setS({ ...s, code: e.target.value.toUpperCase() }), erreur: erreurs.code, maxLength: 30, disabled: !!code, aide: "Ce que le client tape, ex. TABASKI2026" }), _jsx(Champ, { libelle: "Libell\u00E9", obligatoire: true, value: s.libelle, onChange: maj('libelle'), erreur: erreurs.libelle, maxLength: 80, aide: "Pour vous y retrouver" }), _jsx(Champ, { libelle: "R\u00E9duction (%)", inputMode: "numeric", obligatoire: true, value: s.pourcentage, onChange: maj('pourcentage'), erreur: erreurs.pourcentage, aide: "Des frais d'op\u00E9ration" }), _jsx(Champ, { libelle: "Du", type: "date", obligatoire: true, value: s.debut, onChange: maj('debut'), erreur: erreurs.debut }), _jsx(Champ, { libelle: "Au", type: "date", obligatoire: true, value: s.fin, onChange: maj('fin'), erreur: erreurs.fin }), _jsx(Champ, { libelle: "Utilisations au plus", inputMode: "numeric", value: s.max, onChange: maj('max'), erreur: erreurs.max, aide: "Vide : sans plafond" }), _jsxs(Liste, { libelle: "Statut", value: s.actif ? 'ACTIF' : 'INACTIF', onChange: (e) => setS({ ...s, actif: e.target.value === 'ACTIF' }), children: [_jsx("option", { value: "ACTIF", children: "Actif" }), _jsx("option", { value: "INACTIF", children: "D\u00E9sactiv\u00E9" })] })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => surFermer(), children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", children: "Enregistrer" })] })] }));
}
/** Récompense du parrain : % des frais d'opération et durée de validité du code reçu. */
function ReglagesParrainage() {
    const { api } = useSession();
    const [pourcentage, setPourcentage] = useState('');
    const [validite, setValidite] = useState('');
    const [message, setMessage] = useState(null);
    useEffect(() => {
        api.client.GET('/contenus/parrainage').then(({ data }) => { if (data) {
            setPourcentage(String(data.pourcentage));
            setValidite(String(data.validiteJours));
        } });
    }, [api]);
    async function enregistrer(ev) {
        ev.preventDefault();
        setMessage(null);
        const p = Number(pourcentage);
        const v = Number(validite);
        if (!/^\d+$/.test(pourcentage) || p < 1 || p > 100 || !/^\d+$/.test(validite) || v < 1 || v > 365) {
            setMessage({ type: 'erreur', texte: 'Réduction de 1 à 100 %, validité de 1 à 365 jours.' });
            return;
        }
        const { error } = await api.client.PUT('/contenus/parrainage', { body: { pourcentage: p, validiteJours: v } });
        setMessage(error ? { type: 'erreur', texte: messageErreur(error) } : { type: 'succes', texte: 'Récompense enregistrée. Elle vaut pour les prochains parrainages.' });
    }
    return (_jsxs("form", { className: "carte", onSubmit: enregistrer, noValidate: true, "aria-label": "Parrainage", children: [_jsx("h2", { className: "titre-carte", children: "Parrainage" }), _jsx("p", { className: "aide", children: "Quand un filleul paie sa premi\u00E8re assurance, son parrain re\u00E7oit un code promo personnel. Rien pour le filleul." }), message && _jsx(Alerte, { type: message.type, children: message.texte }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "R\u00E9compense du parrain (%)", inputMode: "numeric", value: pourcentage, onChange: (e) => setPourcentage(e.target.value), aide: "Des frais d'op\u00E9ration" }), _jsx(Champ, { libelle: "Validit\u00E9 du code re\u00E7u (jours)", inputMode: "numeric", value: validite, onChange: (e) => setValidite(e.target.value) })] }), _jsx("div", { className: "actions", children: _jsx("button", { type: "submit", className: "bouton secondaire", children: "Enregistrer le parrainage" }) })] }));
}
