import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';
export const voitPromotions = (moi) => estPlateforme(moi) || moi.permissions.includes('42gp');
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
const VIDE = () => ({ titre: '', texte: '', compagnie: '', debut: aujourdhui(), fin: aujourdhui(), ordre: '1', actif: true });
export function verifierPromotion(s) {
    const e = {};
    if (s.titre.trim().length < 2)
        e.titre = '2 caractères minimum.';
    if (!s.debut)
        e.debut = 'Obligatoire.';
    if (!s.fin)
        e.fin = 'Obligatoire.';
    else if (s.debut && s.fin < s.debut)
        e.fin = 'Au plus tôt le jour de début.';
    if (!/^[1-9]\d*$/.test(s.ordre))
        e.ordre = 'Nombre entier, 1 en premier.';
    return e;
}
/** Promotions de l'accueil de l'application (BO-T11). */
export function Promotions() {
    const { api } = useSession();
    const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/contenus/promotions')).data, 'promotions');
    const [compagnies, setCompagnies] = useState([]);
    const [edition, setEdition] = useState(null);
    const [message, setMessage] = useState(null);
    useEffect(() => { api.client.GET('/catalogue/compagnies').then(({ data }) => setCompagnies(data ?? [])); }, [api]);
    async function supprimer(p) {
        if (!window.confirm(`Supprimer « ${p.titre} » ?`))
            return;
        await api.client.DELETE('/contenus/promotions/{id}', { params: { path: { id: p.id } } });
        setMessage('Promotion supprimée.');
        recharger();
    }
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Promotions de l'accueil" }), _jsx("p", { className: "aide", children: "Affich\u00E9es dans l'application du jour de d\u00E9but au jour de fin inclus, si actives. Une promotion expir\u00E9e dispara\u00EEt seule." })] }), edition === null && _jsxs("button", { type: "button", className: "bouton principal", onClick: () => { setMessage(null); setEdition('nouvelle'); }, children: [_jsx(Icone, { nom: "plus" }), "Nouvelle promotion"] })] }), message && _jsx(Alerte, { type: "succes", children: message }), edition !== null && _jsx(Formulaire, { promotion: edition === 'nouvelle' ? null : edition, compagnies: compagnies, surFermer: (texte) => { setEdition(null); if (texte) {
                    setMessage(texte);
                    recharger();
                } } }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Promotion" }), _jsx("th", { scope: "col", children: "P\u00E9riode" }), _jsx("th", { scope: "col", children: "Ordre" }), _jsx("th", { scope: "col", children: "Statut" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Actions" }) })] }) }), _jsx("tbody", { children: donnees?.map((p) => (_jsxs("tr", { children: [_jsx("td", { children: _jsxs("span", { className: "double", children: [p.titre, _jsxs("small", { children: [[p.texte, p.compagnie].filter(Boolean).join(' · '), p.image ? ' · avec image' : ''] })] }) }), _jsxs("td", { children: [dateCourte(p.debut), " \u2192 ", dateCourte(p.fin)] }), _jsx("td", { className: "chiffres", children: p.ordre }), _jsx("td", { children: p.enCours ? _jsx("span", { className: "badge actif", children: "En ligne" }) : !p.actif ? _jsx("span", { className: "badge inactif", children: "D\u00E9sactiv\u00E9e" })
                                                : p.fin < aujourdhui() ? _jsx("span", { className: "badge inactif", children: "Expir\u00E9e" }) : _jsx("span", { className: "badge brouillon", children: "Programm\u00E9e" }) }), _jsxs("td", { className: "actions-ligne", children: [_jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => { setMessage(null); setEdition(p); }, children: "Modifier" }), _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer ${p.titre}`, onClick: () => void supprimer(p), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) })] })] }, p.id))) })] }), donnees && donnees.length === 0 && _jsx("p", { className: "vide", children: "Aucune promotion." })] })] }));
}
function Formulaire({ promotion, compagnies, surFermer }) {
    const { api } = useSession();
    const [s, setS] = useState(promotion ? { titre: promotion.titre, texte: promotion.texte ?? '', compagnie: promotion.compagnie ?? '',
        debut: promotion.debut, fin: promotion.fin, ordre: String(promotion.ordre), actif: promotion.actif } : VIDE());
    const [image, setImage] = useState(null);
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const maj = (k) => (e) => setS({ ...s, [k]: e.target.value });
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        const e = verifierPromotion(s);
        if (image && (!['image/png', 'image/jpeg'].includes(image.type) || image.size > 1024 * 1024))
            e.image = 'PNG ou JPG, 1 Mo maximum.';
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const corps = { titre: s.titre.trim(), texte: s.texte.trim() || null, compagnie: s.compagnie || null, lien: 'SIMULATION',
            debut: s.debut, fin: s.fin, ordre: Number(s.ordre), actif: s.actif, version: promotion?.version ?? null };
        const rep = promotion
            ? await api.client.PUT('/contenus/promotions/{id}', { params: { path: { id: promotion.id } }, body: corps })
            : await api.client.POST('/contenus/promotions', { body: corps });
        if (rep.error) {
            setErreurs(erreursParChamp(rep.error));
            setErreur(messageErreur(rep.error));
            return;
        }
        if (image) {
            const { error } = await api.client.PUT('/contenus/promotions/{id}/image', {
                params: { path: { id: rep.data.id } }, body: image, bodySerializer: (b) => b,
                headers: { 'Content-Type': image.type }
            });
            if (error) {
                setErreur(`Promotion enregistrée, mais l'image est refusée : ${messageErreur(error)}`);
                return;
            }
        }
        surFermer(promotion ? 'Promotion modifiée.' : 'Promotion créée.');
    }
    return (_jsxs("form", { className: "carte", onSubmit: enregistrer, noValidate: true, "aria-label": promotion ? 'Modifier la promotion' : 'Nouvelle promotion', children: [_jsx("h2", { className: "titre-carte", children: promotion ? 'Modifier la promotion' : 'Nouvelle promotion' }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Titre", obligatoire: true, value: s.titre, onChange: maj('titre'), erreur: erreurs.titre, maxLength: 80 }), _jsx(Champ, { libelle: "Texte", value: s.texte, onChange: maj('texte'), erreur: erreurs.texte, maxLength: 200 }), _jsxs(Liste, { libelle: "Compagnie mise en avant", value: s.compagnie, onChange: maj('compagnie'), children: [_jsx("option", { value: "", children: "Aucune" }), compagnies.map((c) => _jsx("option", { value: c.code, children: c.nom }, c.code))] }), _jsx(Champ, { libelle: "Du", type: "date", obligatoire: true, value: s.debut, onChange: maj('debut'), erreur: erreurs.debut }), _jsx(Champ, { libelle: "Au", type: "date", obligatoire: true, value: s.fin, onChange: maj('fin'), erreur: erreurs.fin }), _jsx(Champ, { libelle: "Ordre d'affichage", inputMode: "numeric", obligatoire: true, value: s.ordre, onChange: maj('ordre'), erreur: erreurs.ordre }), _jsxs(Liste, { libelle: "Statut", value: s.actif ? 'ACTIF' : 'INACTIF', onChange: (e) => setS({ ...s, actif: e.target.value === 'ACTIF' }), children: [_jsx("option", { value: "ACTIF", children: "Active" }), _jsx("option", { value: "INACTIF", children: "D\u00E9sactiv\u00E9e" })] }), _jsxs("label", { className: "champ", children: ["Image (PNG ou JPG, 1 Mo)", _jsx("input", { type: "file", accept: "image/png,image/jpeg", onChange: (e) => setImage(e.target.files?.[0] ?? null) }), erreurs.image && _jsx("span", { className: "erreur-champ", children: erreurs.image })] })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => surFermer(), children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", children: "Enregistrer" })] })] }));
}
