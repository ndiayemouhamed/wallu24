import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { usePaysProposes } from '../commun/pays';
import { E164, EMAIL, nettoyer, versE164 } from '../commun/saisie';
import { Logo } from './Logo';
import { useOperateurs } from './ReseauxListe';
const VIDE = { operateurId: '', code: '', nom: '', adresse: '', ville: '', pays: 'SN', telephone: '', email: '', siteWeb: '', ninea: '', registreCommerce: '', tauxRemuneration: '' };
export const CODE_RESEAU = /^[A-Z0-9][A-Z0-9-]{1,29}$/;
/** « 12,5 » ou « 12.50 » → 12.5 ; null si ce n'est pas un taux entre 0 et 100 à 2 décimales. */
export function lireTaux(s) {
    const t = s.trim().replace(',', '.').replace('%', '').trim();
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(t))
        return null;
    const n = Number(t);
    return n >= 0 && n <= 100 ? n : null;
}
export function verifierReseau(f, creation) {
    const e = {};
    const requis = ['nom', 'adresse', 'ville', 'telephone', 'email', 'tauxRemuneration', ...(creation ? ['operateurId', 'code'] : [])];
    for (const k of requis)
        if (!f[k].trim())
            e[k] = 'Obligatoire.';
    if (creation && f.code.trim() && !CODE_RESEAU.test(f.code.trim()))
        e.code = 'Majuscules, chiffres et tirets, 2 à 30 caractères.';
    if (f.telephone.trim() && !E164.test(versE164(f.telephone)))
        e.telephone = 'Numéro invalide, par exemple 77 412 08 15.';
    if (f.email.trim() && !EMAIL.test(f.email.trim()))
        e.email = 'Adresse e-mail invalide.';
    if (f.tauxRemuneration.trim() && lireTaux(f.tauxRemuneration) === null)
        e.tauxRemuneration = 'Un pourcentage entre 0 et 100, 2 décimales au plus.';
    if (f.siteWeb.trim() && !/^https?:\/\/\S+\.\S+/.test(f.siteWeb.trim()))
        e.siteWeb = 'Adresse web invalide, par exemple https://exemple.sn';
    return e;
}
export function ReseauFiche() {
    const { id } = useParams();
    const creation = !id;
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const location = useLocation();
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    const plateforme = !!moi && estPlateforme(moi);
    const operateurs = useOperateurs();
    const [f, setF] = useState({ ...VIDE, operateurId: moi?.operateurId ?? '' });
    const [existant, setExistant] = useState(null);
    const [statut, setStatut] = useState('ACTIF');
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(location.state?.cree ? 'Réseau créé. Vous pouvez maintenant ajouter son logo.' : null);
    const [envoi, setEnvoi] = useState(false);
    const [introuvable, setIntrouvable] = useState(false);
    useEffect(() => {
        if (creation)
            return;
        api.client.GET('/reseaux/{id}', { params: { path: { id: id } } }).then(({ data }) => {
            if (!data) {
                setIntrouvable(true);
                return;
            }
            setExistant(data);
            setStatut(data.statut);
            setF({ operateurId: data.operateurId, code: data.code, nom: data.nom, adresse: data.adresse, ville: data.ville, pays: data.pays,
                telephone: data.telephone, email: data.email, siteWeb: data.siteWeb ?? '', ninea: data.ninea ?? '', registreCommerce: data.registreCommerce ?? '',
                tauxRemuneration: String(data.tauxRemuneration).replace('.', ',') });
        });
    }, [api, id, creation]);
    // Liste déroulante : pays activés dans l'onglet « Pays » ; une fiche existante garde le sien.
    const paysProposes = usePaysProposes(api.client, existant?.pays);
    const paysCourant = f.pays;
    useEffect(() => {
        if (paysProposes.length && !paysProposes.some((x) => x.code === paysCourant))
            setF((v) => ({ ...v, pays: paysProposes[0].code }));
    }, [paysProposes, paysCourant]);
    const operateurCible = creation ? f.operateurId : existant?.operateurId;
    const modifiable = !!moi && (plateforme || (!!moi.operateurId && moi.operateurId === operateurCible && moi.permissions.includes('37mc')));
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "R\u00E9seau introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/reseaux", children: "Revenir \u00E0 la liste" }) })] });
    if (creation && moi && !plateforme && !(moi.operateurId && moi.permissions.includes('37mc')))
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Nouveau r\u00E9seau" }), _jsx(Alerte, { children: "Votre compte ne peut pas cr\u00E9er de r\u00E9seau." })] });
    const maj = (k) => (e) => { setF({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase() : e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const locales = verifierReseau(f, creation);
        setErreurs(locales);
        if (Object.keys(locales).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const commun = nettoyer({ nom: f.nom, adresse: f.adresse, ville: f.ville, pays: f.pays, telephone: versE164(f.telephone), email: f.email,
            siteWeb: f.siteWeb, ninea: f.ninea, registreCommerce: f.registreCommerce }, ['siteWeb', 'ninea', 'registreCommerce']);
        const corps = { ...commun, tauxRemuneration: lireTaux(f.tauxRemuneration) };
        setEnvoi(true);
        const rep = creation
            ? await api.client.POST('/reseaux', { body: { ...corps, operateurId: f.operateurId, code: f.code.trim() } })
            : await api.client.PUT('/reseaux/{id}', { params: { path: { id: id } }, body: { ...corps, statut, version: existant.version } });
        setEnvoi(false);
        if (rep.error) {
            const p = rep.error;
            setErreurs(erreursParChamp(p));
            setErreur(messageErreur(p));
            return;
        }
        if (creation)
            navigate(`/reseaux/${rep.data.id}`, { replace: true, state: { cree: true } });
        else {
            setExistant(rep.data);
            setSucces('Modifications enregistrées.');
        }
    }
    const lecture = !creation && !modifiable;
    const p = { disabled: lecture || envoi };
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/reseaux", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "R\u00E9seaux"] }), _jsx("h1", { className: "titre-page", children: creation ? 'Nouveau réseau' : existant?.nom ?? '…' }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Rattachement" }), _jsxs("div", { className: "grille", children: [creation && plateforme ? (_jsxs(Liste, { libelle: "Op\u00E9rateur", obligatoire: true, value: f.operateurId, onChange: maj('operateurId'), erreur: erreurs.operateurId, ...p, children: [_jsx("option", { value: "", children: "Choisir\u2026" }), operateurs.map((o) => _jsx("option", { value: o.id, children: o.nom }, o.id))] })) : (_jsx(Champ, { libelle: "Op\u00E9rateur", value: operateurs.find((o) => o.id === operateurCible)?.nom ?? '', disabled: true, readOnly: true })), _jsx(Champ, { libelle: "Code", obligatoire: creation, value: f.code, onChange: maj('code'), erreur: erreurs.code, aide: creation ? 'Majuscules, chiffres et tirets. Il ne pourra plus être modifié.' : 'Non modifiable.', disabled: !creation || p.disabled, className: "code" }), _jsx(Champ, { libelle: "R\u00E9mun\u00E9ration (%)", obligatoire: true, inputMode: "decimal", value: f.tauxRemuneration, onChange: maj('tauxRemuneration'), erreur: erreurs.tauxRemuneration, aide: "Part des frais de transaction revers\u00E9e au r\u00E9seau.", ...p }), !creation && (_jsxs(Liste, { libelle: "Statut", value: statut, onChange: (e) => setStatut(e.target.value), ...p, children: [_jsx("option", { value: "ACTIF", children: "Actif" }), _jsx("option", { value: "INACTIF", children: "Inactif" })] }))] })] }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Coordonn\u00E9es" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Nom", obligatoire: true, value: f.nom, onChange: maj('nom'), erreur: erreurs.nom, ...p }), _jsx(Champ, { libelle: "Site web", value: f.siteWeb, onChange: maj('siteWeb'), erreur: erreurs.siteWeb, placeholder: "https://", ...p }), _jsx(Champ, { libelle: "Adresse du si\u00E8ge", obligatoire: true, large: true, value: f.adresse, onChange: maj('adresse'), erreur: erreurs.adresse, ...p }), _jsx(Champ, { libelle: "Ville", obligatoire: true, value: f.ville, onChange: maj('ville'), erreur: erreurs.ville, ...p }), _jsx(Liste, { libelle: "Pays", obligatoire: true, value: f.pays, onChange: maj('pays'), erreur: erreurs.pays, ...p, children: paysProposes.map((x) => _jsx("option", { value: x.code, children: x.libelle }, x.code)) }), _jsx(Champ, { libelle: "T\u00E9l\u00E9phone", obligatoire: true, inputMode: "tel", value: f.telephone, onChange: maj('telephone'), erreur: erreurs.telephone, ...p }), _jsx(Champ, { libelle: "E-mail", obligatoire: true, type: "email", value: f.email, onChange: maj('email'), erreur: erreurs.email, ...p }), _jsx(Champ, { libelle: "NINEA", value: f.ninea, onChange: maj('ninea'), erreur: erreurs.ninea, ...p }), _jsx(Champ, { libelle: "Registre du commerce", value: f.registreCommerce, onChange: maj('registreCommerce'), erreur: erreurs.registreCommerce, ...p })] })] }), !lecture && (_jsxs("div", { className: "actions", children: [_jsx(Link, { to: "/reseaux", className: "bouton secondaire", children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : creation ? 'Créer le réseau' : 'Enregistrer' })] }))] }), !creation && existant && _jsx(Logo, { cible: { type: 'reseaux', id: existant.id }, modifiable: modifiable })] }));
}
