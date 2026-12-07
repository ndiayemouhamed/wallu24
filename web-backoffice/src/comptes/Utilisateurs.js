import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Liste, Pagination } from '../commun/composants';
import { dateCourte, EMAIL } from '../commun/saisie';
import { useChargement, useFiltres } from '../commun/useListe';
export const LIBELLES_PROFIL = {
    ADMIN_PLATEFORME: 'Administrateur plateforme', ADMIN_OPERATEUR: "Administrateur d'opérateur", GESTIONNAIRE_OPERATEUR: "Gestionnaire d'opérateur",
};
/** Utilisateurs du back office (BO-T10). */
export function UtilisateursListe() {
    const { api } = useSession();
    const { filtres, saisie, setSaisie, changer } = useFiltres('');
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/utilisateurs', {
        params: { query: { q: filtres.q.length >= 2 ? filtres.q : undefined, page: filtres.page, taille: 20 } },
    })).data, JSON.stringify(filtres));
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Utilisateurs du back office" }), _jsx("p", { className: "aide", children: "Administrateurs et gestionnaires. Chaque compte a un profil ; un mot de passe provisoire est remis \u00E0 la cr\u00E9ation." })] }), _jsxs(Link, { to: "/utilisateurs/nouveau", className: "bouton principal", children: [_jsx(Icone, { nom: "plus" }), "Nouvel utilisateur"] })] }), _jsx("div", { className: "filtres", children: _jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un utilisateur" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Login, nom ou e-mail", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }) }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Login" }), _jsx("th", { scope: "col", children: "Nom" }), _jsx("th", { scope: "col", children: "Profil" }), _jsx("th", { scope: "col", children: "Op\u00E9rateur" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((u) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/utilisateurs/${u.id}`, className: "lien-ligne code", children: u.login }) }), _jsx("td", { children: u.nom ?? '—' }), _jsx("td", { children: u.profil ? LIBELLES_PROFIL[u.profil] ?? u.profil : '—' }), _jsx("td", { children: u.operateurNom ?? 'Plateforme' }), _jsx("td", { children: _jsx(BadgeStatut, { statut: u.actif ? 'ACTIF' : 'INACTIF' }) })] }, u.id))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucun utilisateur." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (page) => changer({ page }) })] }));
}
function MotDePasse({ login, motDePasse }) {
    const [copie, setCopie] = useState(false);
    return (_jsxs("div", { className: "alerte succes mot-de-passe", role: "status", children: [_jsxs("p", { children: ["Mot de passe provisoire de ", _jsx("strong", { children: login }), ", affich\u00E9 une seule fois : transmettez-le \u00E0 la personne."] }), _jsxs("p", { children: [_jsx("code", { className: "secret", children: motDePasse }), _jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => { void navigator.clipboard?.writeText(motDePasse); setCopie(true); }, children: copie ? 'Copié' : 'Copier' })] })] }));
}
export function UtilisateurFiche() {
    const { id } = useParams();
    const creation = !id;
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const [profils, setProfils] = useState([]);
    const [operateurs, setOperateurs] = useState([]);
    const [existant, setExistant] = useState(null);
    const [s, setS] = useState({ login: '', nom: '', email: '', profil: '', operateurId: '', actif: true });
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const location = useLocation();
    const [secret, setSecret] = useState(location.state?.secret ?? null);
    const [introuvable, setIntrouvable] = useState(false);
    const plateforme = etat.statut === 'connecte' && estPlateforme(etat.moi);
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    useEffect(() => {
        api.client.GET('/utilisateurs/profils').then(({ data }) => setProfils(data ?? []));
        if (plateforme)
            api.client.GET('/operateurs', { params: { query: { taille: 100 } } }).then(({ data }) => setOperateurs((data?.contenu ?? []).map((o) => ({ id: o.id, nom: o.nom }))));
        if (!creation) {
            api.client.GET('/utilisateurs/{id}', { params: { path: { id: id } } }).then(({ data }) => {
                if (!data) {
                    setIntrouvable(true);
                    return;
                }
                setExistant(data);
                setS({ login: data.login, nom: data.nom ?? '', email: data.email ?? '', profil: data.profil ?? '', operateurId: data.operateurId ?? '', actif: data.actif });
            });
        }
    }, [api, id, creation, plateforme]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Utilisateur introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/utilisateurs", children: "Revenir \u00E0 la liste" }) })] });
    const profil = profils.find((p) => p.code === s.profil);
    const soiMeme = !!existant && existant.id === moi?.id;
    const maj = (k) => (e) => { setS({ ...s, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const e = {};
        if (creation && !/^[a-z][a-z0-9._-]{2,63}$/.test(s.login))
            e.login = 'Minuscules, chiffres, point ou tiret ; 3 à 64 caractères (ex. awa.diop).';
        if (s.email.trim() && !EMAIL.test(s.email.trim()))
            e.email = 'Adresse e-mail invalide.';
        if (!s.profil)
            e.profil = 'Choisissez un profil.';
        if (creation && plateforme && profil?.avecOperateur && !s.operateurId)
            e.operateurId = "Choisissez l'opérateur.";
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        if (creation) {
            const { data, error } = await api.client.POST('/utilisateurs', { body: {
                    login: s.login, nom: s.nom.trim() || null, email: s.email.trim() || null, profil: s.profil,
                    operateurId: plateforme && profil?.avecOperateur ? s.operateurId : null
                } });
            if (error) {
                setErreurs(erreursParChamp(error));
                setErreur(messageErreur(error));
                return;
            }
            navigate(`/utilisateurs/${data.utilisateur.id}`, { replace: true, state: { secret: { login: data.utilisateur.login, motDePasse: data.motDePasseProvisoire } } });
            return;
        }
        const { data, error } = await api.client.PUT('/utilisateurs/{id}', { params: { path: { id: id } }, body: {
                nom: s.nom.trim() || null, email: s.email.trim() || null, profil: s.profil, actif: s.actif
            } });
        if (error) {
            setErreurs(erreursParChamp(error));
            setErreur(error.detail ?? messageErreur(error));
            return;
        }
        setExistant(data);
        setSucces(data.actif ? 'Modifications enregistrées.' : 'Compte désactivé : ses sessions sont fermées.');
    }
    async function reinitialiser() {
        setErreur(null);
        setSucces(null);
        const { data, error } = await api.client.POST('/utilisateurs/{id}/mot-de-passe', { params: { path: { id: id } } });
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setSecret({ login: data.utilisateur.login, motDePasse: data.motDePasseProvisoire });
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/utilisateurs", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Utilisateurs"] }), _jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: creation ? 'Nouvel utilisateur' : existant?.login ?? '…' }), existant && _jsxs("p", { className: "aide", children: [existant.operateurNom ?? 'Plateforme', " \u00B7 cr\u00E9\u00E9 le ", dateCourte(existant.creeLe)] })] }), !creation && existant && !soiMeme && _jsx("button", { type: "button", className: "bouton secondaire", onClick: () => void reinitialiser(), children: "Nouveau mot de passe provisoire" })] }), secret && _jsx(MotDePasse, { ...secret }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsx("section", { className: "carte", children: _jsxs("div", { className: "grille", children: [creation && _jsx(Champ, { libelle: "Login", obligatoire: true, value: s.login, onChange: (e) => maj('login')({ target: { value: e.target.value.toLowerCase() } }), erreur: erreurs.login, aide: "Ex. awa.diop" }), _jsx(Champ, { libelle: "Nom", value: s.nom, onChange: maj('nom'), erreur: erreurs.nom }), _jsx(Champ, { libelle: "E-mail", type: "email", value: s.email, onChange: maj('email'), erreur: erreurs.email }), _jsxs(Liste, { libelle: "Profil", obligatoire: true, value: s.profil, onChange: maj('profil'), erreur: erreurs.profil, disabled: soiMeme, children: [_jsx("option", { value: "", children: "Choisir un profil" }), profils.filter((p) => creation || p.avecOperateur === !!existant?.operateurId).map((p) => _jsx("option", { value: p.code, children: p.libelle }, p.code)), !creation && s.profil && !profils.some((p) => p.code === s.profil) && _jsx("option", { value: s.profil, children: LIBELLES_PROFIL[s.profil] ?? s.profil })] }), creation && plateforme && profil?.avecOperateur && (_jsxs(Liste, { libelle: "Op\u00E9rateur", obligatoire: true, value: s.operateurId, onChange: maj('operateurId'), erreur: erreurs.operateurId, children: [_jsx("option", { value: "", children: "Choisir un op\u00E9rateur" }), operateurs.map((o) => _jsx("option", { value: o.id, children: o.nom }, o.id))] })), !creation && (_jsxs(Liste, { libelle: "Statut", value: s.actif ? 'ACTIF' : 'INACTIF', onChange: (e) => setS({ ...s, actif: e.target.value === 'ACTIF' }), disabled: soiMeme, children: [_jsx("option", { value: "ACTIF", children: "Actif" }), _jsx("option", { value: "INACTIF", children: "D\u00E9sactiv\u00E9 : connexion refus\u00E9e" })] }))] }) }), _jsxs("div", { className: "actions", children: [_jsx(Link, { to: "/utilisateurs", className: "bouton secondaire", children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", children: creation ? "Créer l'utilisateur" : 'Enregistrer' })] })] })] }));
}
