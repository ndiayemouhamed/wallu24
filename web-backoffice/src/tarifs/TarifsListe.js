import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';
export const LIBELLES_STATUT = { BROUILLON: 'Brouillon', PUBLIEE: 'Publiée', ARCHIVEE: 'Archivée' };
export function BadgeVersion({ statut }) {
    return _jsx("span", { className: statut === 'PUBLIEE' ? 'badge actif' : statut === 'BROUILLON' ? 'badge brouillon' : 'badge inactif', children: LIBELLES_STATUT[statut] });
}
/** Tarifs des compagnies (BO-T3) : version publiée et brouillon en cours. */
export function TarifsListe() {
    const { api } = useSession();
    const { donnees, chargement } = useChargement(async () => {
        const [tarifs, compagnies] = await Promise.all([api.client.GET('/tarifs/compagnies'), api.client.GET('/catalogue/compagnies')]);
        const noms = new Map((compagnies.data ?? []).map((c) => [c.code, c.nom]));
        const codes = new Set([...(tarifs.data ?? []).map((t) => t.compagnie), ...noms.keys()]);
        return [...codes].map((code) => ({ code, nom: noms.get(code) ?? code, tarif: tarifs.data?.find((t) => t.compagnie === code) }))
            .sort((a, b) => a.nom.localeCompare(b.nom));
    }, 'tarifs');
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Tarifs" }), _jsx("p", { className: "aide", children: "Bar\u00E8me RC, autres garanties, taxes et frais de chaque compagnie. Chaque modification passe par un brouillon contr\u00F4l\u00E9 avant publication." })] }) }), _jsx("div", { className: "tableau-cadre", "aria-busy": chargement, children: _jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Compagnie" }), _jsx("th", { scope: "col", children: "Version publi\u00E9e" }), _jsx("th", { scope: "col", children: "Publi\u00E9e le" }), _jsx("th", { scope: "col", children: "Brouillon" })] }) }), _jsx("tbody", { children: donnees?.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/tarifs/${c.code}`, className: "lien-ligne", children: c.nom }) }), _jsx("td", { className: "chiffres", children: c.tarif?.numeroPublie ? `n° ${c.tarif.numeroPublie}` : 'Aucune' }), _jsx("td", { children: c.tarif?.publieLe ? dateCourte(c.tarif.publieLe) : '—' }), _jsx("td", { children: c.tarif?.brouillonId ? _jsx(Link, { to: `/tarifs/versions/${c.tarif.brouillonId}`, children: "En cours" }) : '—' })] }, c.code))) })] }) })] }));
}
/** Historique des versions d'une compagnie, ouverture d'un brouillon (BO-T5). */
export function TarifsCompagnie() {
    const { code } = useParams();
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const [versions, setVersions] = useState(null);
    const [nom, setNom] = useState(code);
    const [erreur, setErreur] = useState(null);
    const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
    useEffect(() => {
        api.client.GET('/tarifs/compagnies/{code}/versions', { params: { path: { code: code } } }).then(({ data }) => setVersions(data ?? []));
        api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: code } } }).then(({ data }) => { if (data)
            setNom(data.nom); });
    }, [api, code]);
    const brouillon = versions?.find((v) => v.statut === 'BROUILLON');
    async function ouvrir(depuis) {
        setErreur(null);
        const { data, error } = await api.client.POST('/tarifs/compagnies/{code}/versions', {
            params: { path: { code: code } }, body: depuis ? { depuis, commentaire: null } : {},
        });
        if (error) {
            setErreur(error.detail ?? messageErreur(error));
            return;
        }
        navigate(`/tarifs/versions/${data.id}`);
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/tarifs", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Tarifs"] }), _jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsxs("h1", { className: "titre-page", children: ["Tarifs \u00B7 ", nom] }), _jsx("p", { className: "aide", children: "Historique des versions. Reprendre une ancienne version en cr\u00E9e une nouvelle, \u00E0 contr\u00F4ler puis publier." })] }), modifiable && !brouillon && _jsxs("button", { type: "button", className: "bouton principal", onClick: () => void ouvrir(), children: [_jsx(Icone, { nom: "plus" }), "Nouvelle version"] }), brouillon && _jsx(Link, { to: `/tarifs/versions/${brouillon.id}`, className: "bouton principal", children: "Reprendre le brouillon" })] }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "tableau-cadre", "aria-busy": !versions, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Version" }), _jsx("th", { scope: "col", children: "Statut" }), _jsx("th", { scope: "col", children: "Auteur" }), _jsx("th", { scope: "col", children: "Publi\u00E9e le" }), _jsx("th", { scope: "col", children: "Changements" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Actions" }) })] }) }), _jsx("tbody", { children: versions?.map((v) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsxs(Link, { to: `/tarifs/versions/${v.id}`, className: "lien-ligne", children: ["n\u00B0 ", v.numero] }), v.commentaire && _jsxs("small", { className: "aide", children: [" \u00B7 ", v.commentaire] })] }), _jsx("td", { children: _jsx(BadgeVersion, { statut: v.statut }) }), _jsx("td", { children: v.publiePar ?? v.creePar ?? '—' }), _jsx("td", { children: v.publieLe ? dateCourte(v.publieLe) : '—' }), _jsx("td", { children: v.differences ? `RC ${v.differences.rc} · règles ${v.differences.regles} · frais ${v.differences.frais}` : '—' }), _jsx("td", { children: modifiable && !brouillon && v.statut === 'ARCHIVEE' && (_jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => void ouvrir(v.id), children: "Repartir de cette version" })) })] }, v.id))) })] }), versions && versions.length === 0 && _jsx("p", { className: "vide", children: "Aucune version : ouvrez-en une pour saisir les tarifs de cette compagnie." })] })] }));
}
