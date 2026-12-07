import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
export const MOYENS = [['WAVE', 'Wave'], ['ORANGE_MONEY', 'Orange Money'], ['FREE_MONEY', 'Free Money'], ['CARTE', 'Carte bancaire']];
export const PIECES = [
    ['CARTE_GRISE_RECTO', 'Carte grise (recto)'], ['CARTE_GRISE_VERSO', 'Carte grise (verso)'],
    ['PIECE_IDENTITE_RECTO', "Pièce d'identité (recto)"], ['PIECE_IDENTITE_VERSO', "Pièce d'identité (verso)"],
];
/** « 4,5 » → 4.5 ; null si hors 0 à 100 ou plus de 2 décimales. */
export function lirePourcent(v) {
    const t = v.trim().replace(',', '.');
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(t))
        return null;
    const n = Number(t);
    return n <= 100 ? n : null;
}
/** Paramètres de la souscription (BO-T6) ; modifiables par la plateforme. */
export function ParametresSouscription() {
    const { api, etat } = useSession();
    const [frais, setFrais] = useState('');
    const [validite, setValidite] = useState('');
    const [conservation, setConservation] = useState('');
    const [moyens, setMoyens] = useState([]);
    const [modification, setModification] = useState(null);
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const modifiable = etat.statut === 'connecte' && estPlateforme(etat.moi);
    function remplir(p) {
        setFrais(String(p.fraisOperationDefaut).replace('.', ','));
        setValidite(String(p.validiteDevisMinutes));
        setConservation(String(p.conservationDevisJours));
        setMoyens(p.moyensPaiement);
        setModification(p.modifieLe ? `Modifiés le ${dateCourte(p.modifieLe)}${p.modifiePar ? ` par ${p.modifiePar}` : ''}.` : null);
    }
    useEffect(() => { api.client.GET('/parametres/souscription').then(({ data }) => { if (data)
        remplir(data); }); }, [api]);
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const e = {};
        const taux = lirePourcent(frais);
        if (taux === null)
            e.fraisOperationDefaut = 'Pourcentage de 0 à 100, 2 décimales au plus.';
        if (!/^\d+$/.test(validite) || Number(validite) < 5 || Number(validite) > 1440)
            e.validiteDevisMinutes = 'De 5 à 1 440 minutes.';
        if (!/^\d+$/.test(conservation) || Number(conservation) < 1 || Number(conservation) > 90)
            e.conservationDevisJours = 'De 1 à 90 jours.';
        if (moyens.length === 0)
            e.moyensPaiement = 'Gardez au moins un moyen de paiement.';
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        setEnvoi(true);
        const { data, error } = await api.client.PUT('/parametres/souscription', {
            body: { fraisOperationDefaut: taux, validiteDevisMinutes: Number(validite), conservationDevisJours: Number(conservation), moyensPaiement: moyens },
        });
        setEnvoi(false);
        if (error) {
            setErreurs(erreursParChamp(error));
            setErreur(messageErreur(error));
            return;
        }
        remplir(data);
        setSucces('Paramètres enregistrés. Ils s’appliquent aux prochains devis.');
    }
    const p = { disabled: !modifiable || envoi };
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Param\u00E8tres de la souscription" }), _jsxs("p", { className: "aide", children: [modification ?? 'Valeurs par défaut.', " Le taux propre \u00E0 un op\u00E9rateur se r\u00E8gle sur sa fiche ; les pi\u00E8ces exig\u00E9es, sur la fiche de chaque produit."] })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), !modifiable && _jsx(Alerte, { children: "Seul un administrateur plateforme peut modifier ces param\u00E8tres." }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Devis et frais" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Frais d'op\u00E9ration par d\u00E9faut (%)", inputMode: "decimal", value: frais, onChange: (e) => setFrais(e.target.value), erreur: erreurs.fraisOperationDefaut, aide: "Pourcentage de la prime nette, ventes sans op\u00E9rateur", ...p }), _jsx(Champ, { libelle: "Validit\u00E9 d'un devis (minutes)", inputMode: "numeric", value: validite, onChange: (e) => setValidite(e.target.value), erreur: erreurs.validiteDevisMinutes, aide: "Prix garanti pendant cette dur\u00E9e", ...p }), _jsx(Champ, { libelle: "Conservation des devis enregistr\u00E9s (jours)", inputMode: "numeric", value: conservation, onChange: (e) => setConservation(e.target.value), erreur: erreurs.conservationDevisJours, aide: "\u00AB Mes simulations \u00BB de l'application", ...p })] })] }), _jsxs("fieldset", { className: "carte", children: [_jsx("legend", { className: "titre-carte", children: "Moyens de paiement propos\u00E9s" }), _jsx("div", { className: "cases", children: MOYENS.map(([m, l]) => (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: moyens.includes(m), onChange: () => setMoyens(moyens.includes(m) ? moyens.filter((x) => x !== m) : [...moyens, m]), ...p }), l] }, m))) }), erreurs.moyensPaiement && _jsx("span", { className: "erreur-champ", children: erreurs.moyensPaiement })] }), modifiable && _jsx("div", { className: "actions", children: _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : 'Enregistrer' }) })] })] }));
}
/** Pièces exigées pour un produit (BO-T6), sur la fiche produit. */
export function PiecesExigees({ produit }) {
    const { api, etat } = useSession();
    const [pieces, setPieces] = useState(null);
    const [message, setMessage] = useState(null);
    const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
    useEffect(() => {
        api.client.GET('/catalogue/produits/{code}/pieces-requises', { params: { path: { code: produit } } }).then(({ data }) => setPieces(data?.pieces ?? null));
    }, [api, produit]);
    if (!pieces)
        return null;
    async function enregistrer() {
        setMessage(null);
        const { data, error } = await api.client.PUT('/catalogue/produits/{code}/pieces-requises', { params: { path: { code: produit } }, body: { pieces: pieces } });
        if (error) {
            setMessage({ type: 'erreur', texte: messageErreur(error) });
            return;
        }
        setPieces(data.pieces);
        setMessage({ type: 'succes', texte: 'Pièces exigées enregistrées.' });
    }
    return (_jsxs("fieldset", { className: "carte", children: [_jsx("legend", { className: "titre-carte", children: "Pi\u00E8ces exig\u00E9es avant le paiement" }), _jsx("div", { className: "cases", children: PIECES.map(([t, l]) => (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", disabled: !modifiable, checked: pieces.includes(t), onChange: () => setPieces(pieces.includes(t) ? pieces.filter((x) => x !== t) : [...pieces, t]) }), l] }, t))) }), message && _jsx(Alerte, { type: message.type, children: message.texte }), modifiable && _jsx("div", { className: "actions", children: _jsx("button", { type: "button", className: "bouton secondaire", onClick: () => void enregistrer(), children: "Enregistrer les pi\u00E8ces" }) })] }));
}
/** Taux des frais d'opération d'un opérateur (P1), sur sa fiche. */
export function FraisOperateur({ operateurId, modifiable }) {
    const { api } = useSession();
    const [taux, setTaux] = useState(null);
    const [message, setMessage] = useState(null);
    useEffect(() => {
        api.client.GET('/operateurs/{id}/frais-operation', { params: { path: { id: operateurId } } }).then(({ data }) => { if (data)
            setTaux(String(data.taux).replace('.', ',')); });
    }, [api, operateurId]);
    if (taux === null)
        return null;
    async function enregistrer() {
        setMessage(null);
        const n = lirePourcent(taux);
        if (n === null) {
            setMessage({ type: 'erreur', texte: 'Pourcentage de 0 à 100, 2 décimales au plus.' });
            return;
        }
        const { data, error } = await api.client.PUT('/operateurs/{id}/frais-operation', { params: { path: { id: operateurId } }, body: { taux: n } });
        if (error) {
            setMessage({ type: 'erreur', texte: messageErreur(error) });
            return;
        }
        setTaux(String(data.taux).replace('.', ','));
        setMessage({ type: 'succes', texte: 'Taux enregistré pour les prochains devis.' });
    }
    return (_jsxs("section", { className: "carte", "aria-labelledby": "frais-operateur", children: [_jsx("h2", { id: "frais-operateur", className: "titre-carte", children: "Frais d'op\u00E9ration" }), _jsxs("div", { className: "ligne-actions", children: [_jsx(Champ, { libelle: "Taux (% de la prime nette)", inputMode: "decimal", value: taux, onChange: (e) => setTaux(e.target.value), disabled: !modifiable }), modifiable && _jsx("button", { type: "button", className: "bouton secondaire", onClick: () => void enregistrer(), children: "Enregistrer le taux" })] }), message && _jsx(Alerte, { type: message.type, children: message.texte }), _jsxs("p", { className: "aide", children: ["Sans taux propre, le taux par d\u00E9faut des ", _jsx(Link, { to: "/parametres", children: "param\u00E8tres de la souscription" }), " s'applique."] })] }));
}
