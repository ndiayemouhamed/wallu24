import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Pagination } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement, useFiltres } from '../commun/useListe';
import { BadgeContrat } from '../contrats/ContratsListe';
import { montantFcfa } from '../tarifs/modeleRc';
const nomComplet = (c) => `${c.prenom ?? ''} ${c.nom ?? ''}`.trim() || c.telephone;
/** Clients de l'application (BO-T9), plateforme seulement. */
export function ClientsListe() {
    const { api } = useSession();
    const { filtres, saisie, setSaisie, changer } = useFiltres('');
    // « SUPPRIME » n'existe que pour les clients : le type commun des filtres ne le connaît pas.
    const statut = filtres.statut || undefined;
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/clients', {
        params: { query: { q: filtres.q.length >= 2 ? filtres.q : undefined, statut, page: filtres.page, taille: 20 } },
    })).data, JSON.stringify(filtres));
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Clients" }), donnees && _jsxs("p", { className: "aide", children: [donnees.totalElements, " client", donnees.totalElements > 1 ? 's' : '', " inscrit", donnees.totalElements > 1 ? 's' : '', " dans l'application"] })] }) }), _jsxs("div", { className: "filtres", children: [_jsxs("label", { className: "recherche", children: [_jsx("span", { className: "visuellement-cache", children: "Rechercher un client" }), _jsx(Icone, { nom: "loupe" }), _jsx("input", { type: "search", placeholder: "Nom, pr\u00E9nom ou t\u00E9l\u00E9phone", value: saisie, onChange: (e) => setSaisie(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "Filtrer par statut", className: "segments", children: [['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Bloqués'], ['SUPPRIME', 'Supprimés']].map(([v, l]) => (_jsx("button", { type: "button", "aria-pressed": filtres.statut === v, onClick: () => changer({ statut: v, page: 0 }), children: l }, v))) })] }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Client" }), _jsx("th", { scope: "col", children: "T\u00E9l\u00E9phone" }), _jsx("th", { scope: "col", children: "Inscrit le" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.contenu.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/clients/${c.id}`, className: "lien-ligne", children: nomComplet(c) }) }), _jsx("td", { children: c.telephone }), _jsx("td", { children: dateCourte(c.inscritLe) }), _jsx("td", { children: _jsx(StatutClient, { statut: c.statut }) })] }, c.id))) })] }), donnees && donnees.contenu.length === 0 && _jsx("p", { className: "vide", children: "Aucun client ne correspond." })] }), donnees && _jsx(Pagination, { page: donnees.page, totalPages: donnees.totalPages, total: donnees.totalElements, surPage: (page) => changer({ page }) })] }));
}
export function ClientFiche() {
    const { id } = useParams();
    const { api } = useSession();
    const [client, setClient] = useState(null);
    const [introuvable, setIntrouvable] = useState(false);
    const [contrats, setContrats] = useState([]);
    const [motif, setMotif] = useState('');
    const [blocage, setBlocage] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    useEffect(() => {
        api.client.GET('/clients/{id}', { params: { path: { id: id } } }).then(({ data }) => { if (data)
            setClient(data);
        else
            setIntrouvable(true); });
        api.client.GET('/contrats', { params: { query: { client: id, taille: 100 } } }).then(({ data }) => setContrats(data?.contenu ?? []));
    }, [api, id]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Client introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/clients", children: "Revenir \u00E0 la liste" }) })] });
    if (!client)
        return _jsx("p", { className: "aide", "aria-busy": "true", children: "Chargement\u2026" });
    async function bloquer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        if (motif.trim().length < 3) {
            setErreur('Indiquez le motif du blocage.');
            return;
        }
        const { data, error } = await api.client.PUT('/clients/{id}/blocage', { params: { path: { id: id } }, body: { motif: motif.trim() } });
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setClient(data);
        setBlocage(false);
        setMotif('');
        setSucces('Client bloqué : il ne peut plus se connecter et ses sessions sont fermées.');
    }
    async function debloquer() {
        setErreur(null);
        setSucces(null);
        const { data, error } = await api.client.DELETE('/clients/{id}/blocage', { params: { path: { id: id } } });
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setClient(data);
        setSucces('Client débloqué.');
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/clients", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Clients"] }), _jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: nomComplet(client) }), _jsxs("p", { className: "aide", children: [_jsx(StatutClient, { statut: client.statut }), " \u00B7 inscrit le ", dateCourte(client.inscritLe)] })] }), client.statut === 'ACTIF' && !blocage && _jsx("button", { type: "button", className: "bouton danger", onClick: () => setBlocage(true), children: "Bloquer ce client" }), client.statut === 'INACTIF' && _jsx("button", { type: "button", className: "bouton secondaire", onClick: () => void debloquer(), children: "D\u00E9bloquer" })] }), erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), client.blocage && _jsxs(Alerte, { children: ["Bloqu\u00E9 le ", dateCourte(client.blocage.le), client.blocage.par && ` par ${client.blocage.par}`, " : ", client.blocage.motif] }), blocage && (_jsxs("form", { className: "carte", onSubmit: bloquer, noValidate: true, "aria-label": "Bloquer le client", children: [_jsx("h2", { className: "titre-carte", children: "Bloquer le client" }), _jsx("p", { className: "aide", children: "Il ne pourra plus se connecter ; ses sessions ouvertes sont ferm\u00E9es. Ses contrats restent valides." }), _jsx(Champ, { libelle: "Motif", obligatoire: true, large: true, value: motif, onChange: (e) => setMotif(e.target.value) }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => setBlocage(false), children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton danger", children: "Confirmer le blocage" })] })] })), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Identit\u00E9" }), _jsxs("dl", { className: "definitions en-grille", children: [_jsx("dt", { children: "T\u00E9l\u00E9phone" }), _jsx("dd", { children: client.telephone }), _jsx("dt", { children: "Civilit\u00E9" }), _jsx("dd", { children: client.civilite === 'MADAME' ? 'Madame' : client.civilite === 'MONSIEUR' ? 'Monsieur' : '—' }), _jsx("dt", { children: "E-mail" }), _jsx("dd", { children: client.email ?? '—' }), _jsx("dt", { children: "Type" }), _jsx("dd", { children: client.type === 'PROFESSIONNEL' ? 'Professionnel' : client.type === 'PARTICULIER' ? 'Particulier' : '—' }), _jsx("dt", { children: "Sessions ouvertes" }), _jsx("dd", { children: client.sessionsOuvertes })] })] }), _jsxs("section", { className: "carte large", "aria-labelledby": "contrats-client", children: [_jsx("h2", { id: "contrats-client", className: "titre-carte", children: "Contrats" }), contrats.length === 0 ? _jsx("p", { className: "aide", children: "Aucun contrat." }) : (_jsx("ul", { className: "liste-simple", children: contrats.map((c) => (_jsxs("li", { children: [_jsx(Link, { to: `/contrats/${c.id}`, className: "lien-ligne code", children: c.numero }), _jsxs("span", { className: "aide", children: [c.compagnie.nom, " \u00B7 ", c.vehicule.immatriculation, " \u00B7 ", montantFcfa(c.totalPaye)] }), _jsx(BadgeContrat, { statut: c.statut })] }, c.id))) }))] })] }));
}
/** Actif, bloqué par le back office, ou supprimé par le client depuis l'application (contrats archivés). */
function StatutClient({ statut }) {
    if (statut === 'ACTIF')
        return _jsx(BadgeStatut, { statut: "ACTIF" });
    return _jsx("span", { className: "badge annule", children: statut === 'SUPPRIME' ? 'Compte supprimé' : 'Bloqué' });
}
