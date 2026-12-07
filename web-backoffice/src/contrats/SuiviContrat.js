import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { PIECES } from '../parametres/ParametresSouscription';
import { montantFcfa } from '../tarifs/modeleRc';
import { MOYENS } from './outils';
export const LIBELLES_PAIEMENT = { EN_ATTENTE_CONFIRMATION: 'En attente', CONFIRME: 'Confirmé', ECHOUE: 'Échoué', REMBOURSE: 'Remboursé' };
/** BO-D7 : ouverture des pièces réservée aux administrateurs. */
export const ouvrePieces = (moi) => moi.profils.some((p) => p === 'ADMIN_PLATEFORME' || p === 'ADMIN_OPERATEUR');
export function Pieces({ contratId, ouvrir }) {
    const { api } = useSession();
    const [pieces, setPieces] = useState(null);
    const [erreur, setErreur] = useState(null);
    useEffect(() => { api.client.GET('/contrats/{id}/pieces', { params: { path: { id: contratId } } }).then(({ data }) => setPieces(data ?? [])); }, [api, contratId]);
    async function afficher(type) {
        setErreur(null);
        const { data, error } = await api.client.GET('/contrats/{id}/pieces/{typePiece}', { params: { path: { id: contratId, typePiece: type } }, parseAs: 'blob' });
        if (error || !data) {
            setErreur(messageErreur(error));
            return;
        }
        window.open(URL.createObjectURL(data), '_blank', 'noopener');
    }
    return (_jsxs("section", { className: "carte", "aria-labelledby": "pieces-contrat", children: [_jsx("h2", { id: "pieces-contrat", className: "titre-carte", children: "Pi\u00E8ces d\u00E9pos\u00E9es" }), pieces && pieces.length === 0 && _jsx("p", { className: "aide", children: "Aucune pi\u00E8ce." }), _jsx("ul", { className: "liste-simple", children: pieces?.map((p) => (_jsxs("li", { children: [_jsx("span", { className: "ligne-libelle", children: PIECES.find(([t]) => t === p.type)?.[1] ?? p.type }), _jsxs("span", { className: "aide", children: [p.typeContenu === 'application/pdf' ? 'PDF' : 'Photo', " \u00B7 ", Math.ceil(p.taille / 1024), " Ko \u00B7 ", dateCourte(p.deposeLe)] }), ouvrir && _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => void afficher(p.type), children: [_jsx(Icone, { nom: "oeil", taille: 16 }), "Ouvrir"] })] }, p.type))) }), !ouvrir && pieces && pieces.length > 0 && _jsx("p", { className: "aide", children: "L'ouverture des pi\u00E8ces est r\u00E9serv\u00E9e aux administrateurs ; chaque ouverture est enregistr\u00E9e." }), erreur && _jsx(Alerte, { children: erreur })] }));
}
export function Paiements({ contratId, version, peutDeclarer, contratAnnule, surDeclare }) {
    const { api } = useSession();
    const [paiements, setPaiements] = useState(null);
    const [declaration, setDeclaration] = useState(null);
    useEffect(() => { api.client.GET('/contrats/{id}/paiements', { params: { path: { id: contratId } } }).then(({ data }) => setPaiements(data ?? [])); }, [api, contratId, version]);
    const aDeclarer = (p) => !p.remboursement && ((p.statut === 'CONFIRME' && contratAnnule) || p.statut === 'REMBOURSE');
    return (_jsxs("section", { className: "carte large", "aria-labelledby": "paiements-contrat", children: [_jsx("h2", { id: "paiements-contrat", className: "titre-carte", children: "Paiements et notifications" }), _jsxs("div", { className: "tableau-cadre", children: [_jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Lanc\u00E9 le" }), _jsx("th", { scope: "col", children: "Moyen" }), _jsx("th", { scope: "col", className: "droite", children: "Montant" }), _jsx("th", { scope: "col", children: "Statut" }), _jsx("th", { scope: "col", children: "Notifications" }), _jsx("th", { scope: "col", children: "Remboursement" })] }) }), _jsx("tbody", { children: paiements?.map((p) => (_jsxs("tr", { children: [_jsxs("td", { children: [dateCourte(p.creeLe), p.simulateur && _jsx("small", { className: "aide", children: " \u00B7 simulateur" })] }), _jsxs("td", { children: [MOYENS[p.moyen] ?? p.moyen, p.telephone && _jsxs("small", { className: "aide", children: [" \u00B7 ", p.telephone] })] }), _jsx("td", { className: "droite chiffres", children: montantFcfa(p.montant) }), _jsx("td", { children: LIBELLES_PAIEMENT[p.statut] ?? p.statut }), _jsx("td", { children: p.notifications.length === 0 ? '—' : p.notifications.map((n) => _jsxs("span", { className: "double", children: [n.prestataire, " \u00B7 ", n.reference, _jsxs("small", { children: [dateCourte(n.recueLe), n.traitee ? '' : ' · ignorée'] })] }, n.reference + n.recueLe)) }), _jsx("td", { children: p.remboursement ? _jsxs("span", { className: "double", children: [p.remboursement.reference, " \u00B7 ", montantFcfa(p.remboursement.montant), _jsxs("small", { children: ["le ", dateCourte(p.remboursement.le), p.remboursement.declarePar && ` · ${p.remboursement.declarePar}`] })] })
                                                : aDeclarer(p) ? (peutDeclarer ? _jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => setDeclaration(p.id), children: "D\u00E9clarer" }) : 'À rembourser') : '—' })] }, p.id))) })] }), paiements && paiements.length === 0 && _jsx("p", { className: "vide", children: "Aucun paiement." })] }), declaration && (_jsx(FormulaireRemboursement, { montantMax: paiements.find((p) => p.id === declaration).montant, surAnnuler: () => setDeclaration(null), surEnvoyer: async (corps) => {
                    const { error } = await api.client.POST('/paiements/{id}/remboursement', { params: { path: { id: declaration } }, body: corps });
                    if (error)
                        return error;
                    setDeclaration(null);
                    surDeclare();
                    return null;
                } }))] }));
}
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
function FormulaireRemboursement({ montantMax, surEnvoyer, surAnnuler }) {
    const [reference, setReference] = useState('');
    const [le, setLe] = useState(aujourdhui());
    const [montant, setMontant] = useState(String(montantMax));
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    async function envoyer(ev) {
        ev.preventDefault();
        const e = {};
        if (!reference.trim())
            e.reference = 'Obligatoire.';
        const m = Number(montant.replace(/\s/g, ''));
        if (!Number.isInteger(m) || m < 0 || m > montantMax)
            e.montant = `Entre 0 et ${montantMax.toLocaleString('fr-FR')} FCFA.`;
        if (!le || le > aujourdhui())
            e.le = "Au plus aujourd'hui.";
        setErreurs(e);
        if (Object.keys(e).length)
            return;
        const p = await surEnvoyer({ reference: reference.trim(), rembourseLe: le, montant: m });
        if (p) {
            setErreur(p.detail ?? messageErreur(p));
            setErreurs(erreursParChamp(p));
        }
    }
    return (_jsxs("form", { className: "formulaire encadre", onSubmit: envoyer, noValidate: true, "aria-label": "D\u00E9clarer un remboursement", children: [_jsx("p", { className: "aide", children: "Remboursement fait hors de l'application (Wave, Orange Money\u2026) : indiquez sa r\u00E9f\u00E9rence." }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "R\u00E9f\u00E9rence du remboursement", obligatoire: true, value: reference, onChange: (e) => setReference(e.target.value), erreur: erreurs.reference }), _jsx(Champ, { libelle: "Rembours\u00E9 le", type: "date", obligatoire: true, value: le, onChange: (e) => setLe(e.target.value), erreur: erreurs.le }), _jsx(Champ, { libelle: "Montant (FCFA)", inputMode: "numeric", obligatoire: true, value: montant, onChange: (e) => setMontant(e.target.value), erreur: erreurs.montant })] }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: surAnnuler, children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", children: "D\u00E9clarer le remboursement" })] })] }));
}
export function Annulation({ contrat, surAnnule }) {
    const { api } = useSession();
    const [ouvert, setOuvert] = useState(false);
    const [motif, setMotif] = useState('');
    const [rembourser, setRembourser] = useState(false);
    const [remboursement, setRemboursement] = useState({ reference: '', rembourseLe: aujourdhui(), montant: contrat.totalPaye });
    const [erreur, setErreur] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const paye = !!contrat.paiement;
    async function annuler(ev) {
        ev.preventDefault();
        setErreur(null);
        if (motif.trim().length < 3) {
            setErreur('Indiquez le motif de l’annulation.');
            return;
        }
        if (rembourser && !remboursement.reference.trim()) {
            setErreur('Indiquez la référence du remboursement, ou déclarez-le plus tard.');
            return;
        }
        setEnvoi(true);
        const { error } = await api.client.POST('/contrats/{id}/annulation', {
            params: { path: { id: contrat.id } }, body: { motif: motif.trim(), remboursement: rembourser ? { ...remboursement, reference: remboursement.reference.trim() } : null },
        });
        setEnvoi(false);
        if (error) {
            setErreur(error.detail ?? messageErreur(error));
            return;
        }
        surAnnule();
    }
    if (!ouvert) {
        return _jsx("div", { className: "actions gauche", children: _jsx("button", { type: "button", className: "bouton danger", onClick: () => setOuvert(true), children: "Annuler ce contrat" }) });
    }
    return (_jsxs("form", { className: "carte", onSubmit: annuler, noValidate: true, "aria-label": "Annuler le contrat", children: [_jsx("h2", { className: "titre-carte", children: "Annuler le contrat" }), _jsx("p", { className: "aide", children: "Le contrat passe \u00AB Annul\u00E9 \u00BB et l'attestation n'est plus d\u00E9livr\u00E9e. Cette action ne se d\u00E9fait pas." }), _jsx(Champ, { libelle: "Motif", obligatoire: true, large: true, value: motif, onChange: (e) => setMotif(e.target.value) }), paye && (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: rembourser, onChange: (e) => setRembourser(e.target.checked) }), _jsxs("span", { children: ["Le remboursement de ", montantFcfa(contrat.totalPaye), " est d\u00E9j\u00E0 fait : je le d\u00E9clare maintenant"] })] })), rembourser && (_jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "R\u00E9f\u00E9rence du remboursement", obligatoire: true, value: remboursement.reference, onChange: (e) => setRemboursement({ ...remboursement, reference: e.target.value }) }), _jsx(Champ, { libelle: "Rembours\u00E9 le", type: "date", value: remboursement.rembourseLe, onChange: (e) => setRemboursement({ ...remboursement, rembourseLe: e.target.value }) }), _jsx(Champ, { libelle: "Montant (FCFA)", inputMode: "numeric", value: String(remboursement.montant), onChange: (e) => setRemboursement({ ...remboursement, montant: Number(e.target.value.replace(/\s/g, '')) || 0 }) })] })), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => setOuvert(false), children: "Ne pas annuler" }), _jsx("button", { type: "submit", className: "bouton danger", disabled: envoi, children: envoi ? 'Annulation…' : "Confirmer l'annulation" })] })] }));
}
