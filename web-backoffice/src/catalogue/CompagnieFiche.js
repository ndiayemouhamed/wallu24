import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Liste } from '../commun/composants';
import { E164, EMAIL, versE164 } from '../commun/saisie';
import { Logo } from '../organisation/Logo';
const VIDE = { code: '', nom: '', adresse: '', contactNom: '', telephone: '', email: '', registreCommerce: '' };
export function verifierCompagnie(s, creation) {
    const e = {};
    if (creation && !/^[A-Z][A-Z0-9]{1,19}$/.test(s.code.trim()))
        e.code = 'Majuscules et chiffres, 2 à 20 caractères (ex. SONAM).';
    if (s.nom.trim().length < 2)
        e.nom = s.nom.trim() ? '2 caractères minimum.' : 'Obligatoire.';
    if (s.telephone.trim() && !E164.test(versE164(s.telephone)))
        e.telephone = 'Numéro invalide, par exemple 33 889 00 00.';
    if (s.email.trim() && !EMAIL.test(s.email.trim()))
        e.email = 'Adresse e-mail invalide.';
    return e;
}
const ouNull = (v) => (v.trim() ? v.trim() : null);
/** Fiche d'une compagnie (BO-T2) : identité, activation, logo et produits. */
export function CompagnieFiche() {
    const { code } = useParams();
    const creation = !code;
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const location = useLocation();
    const [saisie, setSaisie] = useState(VIDE);
    const [existante, setExistante] = useState(null);
    const [actif, setActif] = useState(true);
    const [produits, setProduits] = useState([]);
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(location.state?.cree ? 'Compagnie créée. Ajoutez son logo puis ses produits.' : null);
    const [envoi, setEnvoi] = useState(false);
    const [introuvable, setIntrouvable] = useState(false);
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    const modifiable = !!moi && peut(moi, PERMISSIONS_CATALOGUE.compagnies);
    const produitsModifiables = !!moi && peut(moi, PERMISSIONS_CATALOGUE.produits);
    useEffect(() => {
        if (creation)
            return;
        api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: code } } }).then(({ data }) => {
            if (!data) {
                setIntrouvable(true);
                return;
            }
            setExistante(data);
            setActif(data.actif);
            setSaisie({ code: data.code, nom: data.nom, adresse: data.adresse ?? '', contactNom: data.contactNom ?? '',
                telephone: data.telephone ?? '', email: data.email ?? '', registreCommerce: data.registreCommerce ?? '' });
        });
        api.client.GET('/catalogue/produits').then(({ data }) => setProduits((data ?? []).filter((p) => p.compagnie === code)));
    }, [api, code, creation]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Compagnie introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/compagnies", children: "Revenir \u00E0 la liste" }) })] });
    if (creation && moi && !modifiable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Nouvelle compagnie" }), _jsx(Alerte, { children: "Votre compte ne peut pas cr\u00E9er de compagnie." })] });
    const maj = (k) => (e) => { setSaisie({ ...saisie, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const locales = verifierCompagnie(saisie, creation);
        setErreurs(locales);
        if (Object.keys(locales).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const commun = {
            nom: saisie.nom.trim(), adresse: ouNull(saisie.adresse), contactNom: ouNull(saisie.contactNom),
            telephone: saisie.telephone.trim() ? versE164(saisie.telephone) : null, email: ouNull(saisie.email),
            registreCommerce: ouNull(saisie.registreCommerce),
        };
        setEnvoi(true);
        const rep = creation
            ? await api.client.POST('/catalogue/compagnies', { body: { ...commun, code: saisie.code.trim() } })
            : await api.client.PUT('/catalogue/compagnies/{code}', { params: { path: { code: code } }, body: { ...commun, actif, version: existante.version } });
        setEnvoi(false);
        if (rep.error) {
            const p = rep.error;
            setErreurs(erreursParChamp(p));
            setErreur(messageErreur(p));
            return;
        }
        if (creation)
            navigate(`/compagnies/${rep.data.code}`, { replace: true, state: { cree: true } });
        else {
            setExistante(rep.data);
            setSucces(actif ? 'Modifications enregistrées.' : 'Modifications enregistrées. La compagnie n\'apparaît plus dans les simulations.');
        }
    }
    const lecture = !modifiable;
    const p = { disabled: lecture || envoi };
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/compagnies", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Compagnies"] }), _jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: creation ? 'Nouvelle compagnie' : existante?.nom ?? '…' }), _jsx("p", { className: "aide", children: creation ? 'Le code ne change plus après la création. Les champs marqués * sont obligatoires.'
                                : existante && _jsxs(_Fragment, { children: ["Code ", _jsx("span", { className: "code", children: existante.code }), " \u00B7 ", _jsx(BadgeStatut, { statut: existante.actif ? 'ACTIF' : 'INACTIF' })] }) })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Identit\u00E9" }), _jsxs("div", { className: "grille", children: [creation && _jsx(Champ, { libelle: "Code", obligatoire: true, value: saisie.code, onChange: (e) => maj('code')({ target: { value: e.target.value.toUpperCase() } }), erreur: erreurs.code, aide: "Ex. SONAM", ...p }), _jsx(Champ, { libelle: "Nom", obligatoire: true, value: saisie.nom, onChange: maj('nom'), erreur: erreurs.nom, ...p }), _jsx(Champ, { libelle: "T\u00E9l\u00E9phone du service client", inputMode: "tel", value: saisie.telephone, onChange: maj('telephone'), erreur: erreurs.telephone, aide: "Bouton \u00AB Appeler \u00BB de l'application", ...p }), _jsx(Champ, { libelle: "E-mail", type: "email", value: saisie.email, onChange: maj('email'), erreur: erreurs.email, ...p }), _jsx(Champ, { libelle: "Adresse", large: true, value: saisie.adresse, onChange: maj('adresse'), erreur: erreurs.adresse, ...p }), _jsx(Champ, { libelle: "Contact", value: saisie.contactNom, onChange: maj('contactNom'), erreur: erreurs.contactNom, ...p }), _jsx(Champ, { libelle: "Registre du commerce", value: saisie.registreCommerce, onChange: maj('registreCommerce'), erreur: erreurs.registreCommerce, ...p }), !creation && (_jsxs(Liste, { libelle: "Statut", value: actif ? 'ACTIF' : 'INACTIF', onChange: (e) => setActif(e.target.value === 'ACTIF'), ...p, children: [_jsx("option", { value: "ACTIF", children: "Active : propos\u00E9e dans les simulations" }), _jsx("option", { value: "INACTIF", children: "Inactive : retir\u00E9e des simulations" })] }))] })] }), !lecture && (_jsxs("div", { className: "actions", children: [_jsx(Link, { to: "/compagnies", className: "bouton secondaire", children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : creation ? 'Créer la compagnie' : 'Enregistrer' })] }))] }), !creation && existante && _jsx(Logo, { cible: { type: 'compagnies', id: existante.code }, modifiable: modifiable }), !creation && existante && _jsx(ProduitsCompagnie, { compagnie: existante.code, produits: produits, modifiable: produitsModifiables })] }));
}
function ProduitsCompagnie({ compagnie, produits, modifiable }) {
    const { api } = useSession();
    const navigate = useNavigate();
    const [branches, setBranches] = useState([]);
    const [branche, setBranche] = useState('');
    const [erreur, setErreur] = useState(null);
    useEffect(() => { api.client.GET('/catalogue/branches').then(({ data }) => setBranches(data ?? [])); }, [api]);
    const libres = branches.filter((b) => !produits.some((p) => p.brancheId === b.id));
    async function ajouter() {
        setErreur(null);
        const { data, error } = await api.client.POST('/catalogue/produits', { body: { compagnie, brancheId: Number(branche) } });
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        navigate(`/produits/${data.code}`);
    }
    return (_jsxs("section", { className: "carte", "aria-labelledby": "produits-compagnie", children: [_jsx("h2", { id: "produits-compagnie", className: "titre-carte", children: "Produits" }), produits.length === 0 ? _jsx("p", { className: "aide", children: "Aucun produit : la compagnie n'appara\u00EEt dans aucune simulation." }) : (_jsx("ul", { className: "liste-simple", children: produits.map((p) => (_jsxs("li", { children: [_jsx(Link, { to: `/produits/${p.code}`, className: "lien-ligne", children: p.brancheLibelle }), _jsxs("span", { className: "aide", children: [p.nombreCategories, " cat\u00E9gorie", p.nombreCategories > 1 ? 's' : '', " \u00B7 ", p.nombreGaranties, " garantie", p.nombreGaranties > 1 ? 's' : ''] }), _jsx(BadgeStatut, { statut: p.actif ? 'ACTIF' : 'INACTIF' })] }, p.code))) })), modifiable && libres.length > 0 && (_jsxs("div", { className: "ligne-actions", children: [_jsxs(Liste, { libelle: "Nouvelle branche", value: branche, onChange: (e) => setBranche(e.target.value), children: [_jsx("option", { value: "", children: "Choisir une branche" }), libres.map((b) => _jsx("option", { value: b.id, children: b.libelle }, b.id))] }), _jsxs("button", { type: "button", className: "bouton secondaire", disabled: !branche, onClick: () => void ajouter(), children: [_jsx(Icone, { nom: "plus" }), "Ajouter le produit"] })] })), erreur && _jsx(Alerte, { children: erreur })] }));
}
