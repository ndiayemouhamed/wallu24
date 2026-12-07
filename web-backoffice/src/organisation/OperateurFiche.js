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
import { FraisOperateur } from '../parametres/ParametresSouscription';
const VIDE = { nom: '', adresse: '', ville: '', pays: 'SN', telephone: '', email: '', contactNom: '', contactPrenom: '', contactTelephone: '', contactEmail: '', ninea: '', registreCommerce: '', siteWeb: '' };
/** Contrôles locaux, alignés sur le contrat ; le serveur reste juge (unicité, etc.). */
export function verifierOperateur(s) {
    const e = {};
    const requis = ['nom', 'adresse', 'ville', 'telephone', 'email', 'contactNom', 'contactPrenom', 'contactTelephone', 'contactEmail', 'ninea', 'registreCommerce'];
    for (const k of requis)
        if (!String(s[k] ?? '').trim())
            e[k] = 'Obligatoire.';
    if (s.nom.trim() && s.nom.trim().length < 2)
        e.nom = '2 caractères minimum.';
    for (const k of ['telephone', 'contactTelephone'])
        if (s[k].trim() && !E164.test(versE164(s[k])))
            e[k] = 'Numéro invalide, par exemple 77 412 08 15.';
    for (const k of ['email', 'contactEmail'])
        if (s[k].trim() && !EMAIL.test(s[k].trim()))
            e[k] = 'Adresse e-mail invalide.';
    if (s.siteWeb && s.siteWeb.trim() && !/^https?:\/\/\S+\.\S+/.test(s.siteWeb.trim()))
        e.siteWeb = 'Adresse web invalide, par exemple https://exemple.sn';
    return e;
}
export function OperateurFiche() {
    const { id } = useParams();
    const creation = !id;
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const location = useLocation();
    const [saisie, setSaisie] = useState(VIDE);
    const [existant, setExistant] = useState(null);
    const [statut, setStatut] = useState('ACTIF');
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(location.state?.cree ? 'Opérateur créé. Vous pouvez maintenant ajouter son logo.' : null);
    const [envoi, setEnvoi] = useState(false);
    const [introuvable, setIntrouvable] = useState(false);
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    const modifiable = !!moi && (estPlateforme(moi) || (moi.operateurId === id && moi.permissions.includes('48gco')));
    useEffect(() => {
        if (creation)
            return;
        api.client.GET('/operateurs/{id}', { params: { path: { id: id } } }).then(({ data }) => {
            if (!data) {
                setIntrouvable(true);
                return;
            }
            setExistant(data);
            setStatut(data.statut);
            setSaisie({ ...VIDE, ...Object.fromEntries(Object.keys(VIDE).map((k) => [k, data[k] ?? ''])) });
        });
    }, [api, id, creation]);
    // Liste déroulante : pays activés dans l'onglet « Pays » ; une fiche existante garde le sien.
    const paysProposes = usePaysProposes(api.client, existant?.pays);
    const paysCourant = saisie.pays;
    useEffect(() => {
        if (paysProposes.length && !paysProposes.some((x) => x.code === paysCourant))
            setSaisie((v) => ({ ...v, pays: paysProposes[0].code }));
    }, [paysProposes, paysCourant]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Op\u00E9rateur introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/operateurs", children: "Revenir \u00E0 la liste" }) })] });
    if (creation && moi && !estPlateforme(moi))
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Nouvel op\u00E9rateur" }), _jsx(Alerte, { children: "Seul un administrateur plateforme peut cr\u00E9er un op\u00E9rateur." })] });
    const maj = (k) => (e) => { setSaisie({ ...saisie, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const locales = verifierOperateur(saisie);
        setErreurs(locales);
        if (Object.keys(locales).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const corps = nettoyer({ ...saisie, telephone: versE164(saisie.telephone), contactTelephone: versE164(saisie.contactTelephone) }, ['siteWeb']);
        setEnvoi(true);
        const rep = creation
            ? await api.client.POST('/operateurs', { body: corps })
            : await api.client.PUT('/operateurs/{id}', { params: { path: { id: id } }, body: { ...corps, statut, version: existant.version } });
        setEnvoi(false);
        if (rep.error) {
            const p = rep.error;
            setErreurs(erreursParChamp(p));
            setErreur(messageErreur(p));
            return;
        }
        if (creation)
            navigate(`/operateurs/${rep.data.id}`, { replace: true, state: { cree: true } });
        else {
            setExistant(rep.data);
            setSucces('Modifications enregistrées.');
        }
    }
    const lecture = !creation && !modifiable;
    const p = { disabled: lecture || envoi };
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/operateurs", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Op\u00E9rateurs"] }), _jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: creation ? 'Nouvel opérateur' : existant?.nom ?? '…' }), _jsx("p", { className: "aide", children: creation
                                ? "Le code (par exemple SN-TERANGA-0007) est attribué à l'enregistrement et ne change plus. Les champs marqués * sont obligatoires."
                                : existant && _jsxs(_Fragment, { children: ["Code ", _jsx("span", { className: "code", children: existant.code })] }) })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Identit\u00E9" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Nom", obligatoire: true, value: saisie.nom, onChange: maj('nom'), erreur: erreurs.nom, ...p }), _jsx(Champ, { libelle: "Site web", value: saisie.siteWeb ?? '', onChange: maj('siteWeb'), erreur: erreurs.siteWeb, placeholder: "https://", ...p }), _jsx(Champ, { libelle: "Adresse", obligatoire: true, large: true, value: saisie.adresse, onChange: maj('adresse'), erreur: erreurs.adresse, ...p }), _jsx(Champ, { libelle: "Ville", obligatoire: true, value: saisie.ville, onChange: maj('ville'), erreur: erreurs.ville, ...p }), _jsx(Liste, { libelle: "Pays", obligatoire: true, value: saisie.pays, onChange: maj('pays'), erreur: erreurs.pays, ...p, children: paysProposes.map((x) => _jsx("option", { value: x.code, children: x.libelle }, x.code)) }), _jsx(Champ, { libelle: "T\u00E9l\u00E9phone", obligatoire: true, inputMode: "tel", value: saisie.telephone, onChange: maj('telephone'), erreur: erreurs.telephone, ...p }), _jsx(Champ, { libelle: "E-mail", obligatoire: true, type: "email", value: saisie.email, onChange: maj('email'), erreur: erreurs.email, ...p })] })] }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Contact principal" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Pr\u00E9nom", obligatoire: true, value: saisie.contactPrenom, onChange: maj('contactPrenom'), erreur: erreurs.contactPrenom, ...p }), _jsx(Champ, { libelle: "Nom", obligatoire: true, value: saisie.contactNom, onChange: maj('contactNom'), erreur: erreurs.contactNom, ...p }), _jsx(Champ, { libelle: "T\u00E9l\u00E9phone", obligatoire: true, inputMode: "tel", value: saisie.contactTelephone, onChange: maj('contactTelephone'), erreur: erreurs.contactTelephone, ...p }), _jsx(Champ, { libelle: "E-mail", obligatoire: true, type: "email", value: saisie.contactEmail, onChange: maj('contactEmail'), erreur: erreurs.contactEmail, ...p })] })] }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Informations l\u00E9gales" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "NINEA", obligatoire: true, value: saisie.ninea, onChange: maj('ninea'), erreur: erreurs.ninea, ...p }), _jsx(Champ, { libelle: "Registre du commerce", obligatoire: true, value: saisie.registreCommerce, onChange: maj('registreCommerce'), erreur: erreurs.registreCommerce, ...p }), !creation && (_jsxs(Liste, { libelle: "Statut", value: statut, onChange: (e) => setStatut(e.target.value), ...p, children: [_jsx("option", { value: "ACTIF", children: "Actif" }), _jsx("option", { value: "INACTIF", children: "Inactif" })] }))] })] }), !lecture && (_jsxs("div", { className: "actions", children: [_jsx(Link, { to: "/operateurs", className: "bouton secondaire", children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : creation ? "Créer l'opérateur" : 'Enregistrer' })] }))] }), !creation && existant && _jsx(Logo, { cible: { type: 'operateurs', id: existant.id }, modifiable: modifiable }), !creation && existant && _jsx(FraisOperateur, { operateurId: existant.id, modifiable: modifiable })] }));
}
