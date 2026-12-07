import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Alerte, BadgeStatut } from '../commun/composants';
import { useChargement } from '../commun/useListe';
/** Catalogue générique (BO-T2) : libellés et activation des branches, catégories et garanties. */
export function Generique() {
    const { api, etat } = useSession();
    const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/catalogue/branches')).data, 'branches');
    const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.generique);
    const [message, setMessage] = useState(null);
    async function enregistrer(cible, l, libelle, actif, app) {
        setMessage(null);
        const commun = { libelle: libelle.trim(), description: l.description ?? null, actif, version: l.version };
        const { error } = cible.nature === 'branche'
            ? await api.client.PUT('/catalogue/branches/{id}', { params: { path: { id: Number(cible.id) } }, body: { ...commun, slogan: cible.slogan ?? null } })
            : cible.nature === 'sous-branche'
                ? await api.client.PUT('/catalogue/sous-branches/{id}', { params: { path: { id: Number(cible.id) } }, body: {
                        ...commun, slogan: cible.slogan ?? null,
                        titreApplication: app?.titre.trim() || null, sousTitreApplication: app?.sousTitre.trim() || null,
                    } })
                : await api.client.PUT('/catalogue/garanties/{code}', { params: { path: { code: cible.id } }, body: commun });
        if (error) {
            setMessage({ type: 'erreur', texte: error.detail ?? messageErreur(error) });
            return false;
        }
        setMessage({ type: 'succes', texte: `« ${libelle.trim()} » enregistré.` });
        recharger();
        return true;
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Catalogue g\u00E9n\u00E9rique" }), _jsx("p", { className: "aide", children: "Branches, cat\u00E9gories de v\u00E9hicule et garanties communes \u00E0 toutes les compagnies. Une garantie d\u00E9sactiv\u00E9e n'est plus propos\u00E9e. Une cat\u00E9gorie d\u00E9sactiv\u00E9e dispara\u00EEt de l'application ; son titre et son sous-titre sont ceux de l'\u00E9cran \u00AB Cat\u00E9gorie \u00BB du mobile." })] }) }), message && _jsx(Alerte, { type: message.type, children: message.texte }), _jsx("div", { "aria-busy": chargement, className: "formulaire", children: donnees?.map((b) => (_jsxs("section", { className: "carte", "aria-labelledby": `branche-${b.id}`, children: [_jsxs("h2", { id: `branche-${b.id}`, className: "titre-carte", children: [b.libelle, " ", _jsx("span", { className: "code", children: b.type })] }), _jsx(LigneEditable, { ligne: { cle: `b${b.id}`, ...b }, modifiable: modifiable, nature: "Branche", surEnregistrer: (lib, act) => enregistrer({ nature: 'branche', id: String(b.id), slogan: b.slogan }, b, lib, act) }), b.sousBranches.length > 0 && _jsx("h3", { className: "sous-titre", children: "Cat\u00E9gories" }), b.sousBranches.map((s) => (_jsx(LigneEditable, { ligne: { cle: `s${s.id}`, ...s }, code: s.categorie, modifiable: modifiable, nature: "Cat\u00E9gorie", application: { titre: s.titreApplication ?? '', sousTitre: s.sousTitreApplication ?? '' }, surEnregistrer: (lib, act, app) => enregistrer({ nature: 'sous-branche', id: String(s.id), slogan: s.slogan }, s, lib, act, app) }, s.id))), b.garanties.length > 0 && _jsx("h3", { className: "sous-titre", children: "Garanties" }), b.garanties.map((g) => (_jsx(LigneEditable, { ligne: { cle: g.code, ...g, verrouille: g.obligatoire }, code: g.code, modifiable: modifiable, nature: "Garantie", surEnregistrer: (lib, act) => enregistrer({ nature: 'garantie', id: g.code }, g, lib, act) }, g.code)))] }, b.id))) })] }));
}
function LigneEditable({ ligne, code, modifiable, nature, application, surEnregistrer }) {
    const [edition, setEdition] = useState(false);
    const [libelle, setLibelle] = useState(ligne.libelle);
    const [actif, setActif] = useState(ligne.actif);
    const [app, setApp] = useState(application);
    if (!edition) {
        return (_jsxs("div", { className: "ligne-catalogue", children: [code && _jsx("span", { className: "code", children: code }), _jsxs("span", { className: "ligne-libelle", children: [ligne.libelle, application && (application.titre || application.sousTitre) && (_jsxs("span", { className: "aide", children: [" \u00B7 Application : ", application.titre || ligne.libelle, application.sousTitre ? ` — ${application.sousTitre}` : ''] }))] }), ligne.verrouille && _jsx("span", { className: "aide", children: "obligatoire" }), _jsx(BadgeStatut, { statut: ligne.actif ? 'ACTIF' : 'INACTIF' }), modifiable && _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Modifier ${nature.toLowerCase()} ${ligne.libelle}`, onClick: () => { setLibelle(ligne.libelle); setActif(ligne.actif); setApp(application); setEdition(true); }, children: "Modifier" })] }));
    }
    return (_jsxs("div", { className: "ligne-catalogue edition", children: [code && _jsx("span", { className: "code", children: code }), _jsxs("label", { className: "ligne-libelle", children: [_jsx("span", { className: "visuellement-cache", children: "Libell\u00E9" }), _jsx("input", { value: libelle, onChange: (e) => setLibelle(e.target.value) })] }), app && (_jsxs(_Fragment, { children: [_jsxs("label", { className: "ligne-libelle", children: [_jsx("span", { className: "visuellement-cache", children: "Titre dans l'application" }), _jsx("input", { value: app.titre, maxLength: 60, placeholder: "Titre dans l'application", onChange: (e) => setApp({ ...app, titre: e.target.value }) })] }), _jsxs("label", { className: "ligne-libelle", children: [_jsx("span", { className: "visuellement-cache", children: "Sous-titre dans l'application" }), _jsx("input", { value: app.sousTitre, maxLength: 100, placeholder: "Sous-titre dans l'application", onChange: (e) => setApp({ ...app, sousTitre: e.target.value }) })] })] })), _jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: actif, disabled: ligne.verrouille, onChange: (e) => setActif(e.target.checked) }), "Active"] }), _jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => setEdition(false), children: "Annuler" }), _jsx("button", { type: "button", className: "bouton principal petit", disabled: libelle.trim().length < 2, onClick: async () => { if (await surEnregistrer(libelle, actif, app))
                    setEdition(false); }, children: "Enregistrer" })] }));
}
