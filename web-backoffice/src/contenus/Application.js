import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';
/** Pilotage de l'application mobile : réservé à la plateforme. */
export const voitApplication = (moi) => estPlateforme(moi);
const VIDE = { code: '', libelle: '', description: '', actif: false, android: true, ios: true, web: true, versionMin: '', pourcentage: '100' };
export function verifierFonctionnalite(s, creation) {
    const e = {};
    if (creation && !/^[a-z][a-z0-9_]{1,39}$/.test(s.code))
        e.code = 'Minuscules, chiffres et _ (ex. : declaration_sinistre).';
    if (s.libelle.trim().length < 2)
        e.libelle = '2 caractères minimum.';
    if (s.versionMin.trim() && !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s.versionMin.trim()))
        e.versionMin = 'Format 1.2.3.';
    if (!/^\d{1,3}$/.test(s.pourcentage) || Number(s.pourcentage) > 100)
        e.pourcentage = 'De 0 à 100.';
    if (!s.android && !s.ios && !s.web)
        e.plateformes = 'Au moins une plateforme.';
    return e;
}
const plateformes = (f) => [f.android && 'Android', f.ios && 'iOS', f.web && 'Web'].filter(Boolean).join(', ');
/** Feature flags : activer une fonctionnalité de l'application sans nouvelle version. */
export function Fonctionnalites() {
    const { api } = useSession();
    const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/application/fonctionnalites')).data, 'fonctionnalites');
    const [edition, setEdition] = useState(null);
    const [message, setMessage] = useState(null);
    async function supprimer(f) {
        if (!window.confirm(`Supprimer « ${f.libelle} » ? L'application la considérera comme désactivée.`))
            return;
        await api.client.DELETE('/application/fonctionnalites/{code}', { params: { path: { code: f.code } } });
        setMessage('Fonctionnalité supprimée.');
        recharger();
    }
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Fonctionnalit\u00E9s de l'application" }), _jsx("p", { className: "aide", children: "Feature flags : l'application les relit \u00E0 chaque ouverture. Une fonctionnalit\u00E9 inconnue ou supprim\u00E9e est d\u00E9sactiv\u00E9e. Le pourcentage active la fonctionnalit\u00E9 pour une partie des t\u00E9l\u00E9phones seulement (toujours les m\u00EAmes)." })] }), edition === null && _jsxs("button", { type: "button", className: "bouton principal", onClick: () => { setMessage(null); setEdition('nouvelle'); }, children: [_jsx(Icone, { nom: "plus" }), "Nouvelle fonctionnalit\u00E9"] })] }), message && _jsx(Alerte, { type: "succes", children: message }), edition !== null && _jsx(FormulaireFonctionnalite, { fonctionnalite: edition === 'nouvelle' ? null : edition, surFermer: (texte) => { setEdition(null); if (texte) {
                    setMessage(texte);
                    recharger();
                } } }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Fonctionnalit\u00E9" }), _jsx("th", { scope: "col", children: "Plateformes" }), _jsx("th", { scope: "col", children: "Version min." }), _jsx("th", { scope: "col", children: "Part" }), _jsx("th", { scope: "col", children: "Statut" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Actions" }) })] }) }), _jsx("tbody", { children: donnees?.map((f) => (_jsxs("tr", { children: [_jsx("td", { children: _jsxs("span", { className: "double", children: [f.libelle, _jsxs("small", { children: [f.code, f.description ? ` · ${f.description}` : '', " \u00B7 modifi\u00E9e le ", dateCourte(f.modifieLe)] })] }) }), _jsx("td", { children: plateformes(f) }), _jsx("td", { children: f.versionMin ?? '—' }), _jsxs("td", { className: "chiffres", children: [f.pourcentage, " %"] }), _jsx("td", { children: f.actif ? _jsx("span", { className: "badge actif", children: "Activ\u00E9e" }) : _jsx("span", { className: "badge inactif", children: "D\u00E9sactiv\u00E9e" }) }), _jsxs("td", { className: "actions-ligne", children: [_jsx("button", { type: "button", className: "bouton secondaire petit", onClick: () => { setMessage(null); setEdition(f); }, children: "Modifier" }), _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer ${f.libelle}`, onClick: () => void supprimer(f), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) })] })] }, f.code))) })] }), donnees && donnees.length === 0 && _jsx("p", { className: "vide", children: "Aucune fonctionnalit\u00E9 pilot\u00E9e." })] })] }));
}
function FormulaireFonctionnalite({ fonctionnalite: f, surFermer }) {
    const { api } = useSession();
    const [s, setS] = useState(f ? { code: f.code, libelle: f.libelle, description: f.description ?? '', actif: f.actif,
        android: f.android, ios: f.ios, web: f.web, versionMin: f.versionMin ?? '', pourcentage: String(f.pourcentage) } : VIDE);
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const maj = (k) => (e) => setS({ ...s, [k]: e.target.value });
    const coche = (k, libelle) => (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: s[k], onChange: (e) => setS({ ...s, [k]: e.target.checked }) }), libelle] }));
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        const e = verifierFonctionnalite(s, !f);
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const corps = { code: f ? f.code : s.code, libelle: s.libelle.trim(), description: s.description.trim() || null, actif: s.actif,
            android: s.android, ios: s.ios, web: s.web, versionMin: s.versionMin.trim() || null, pourcentage: Number(s.pourcentage), version: f?.version ?? null };
        const rep = f
            ? await api.client.PUT('/application/fonctionnalites/{code}', { params: { path: { code: f.code } }, body: corps })
            : await api.client.POST('/application/fonctionnalites', { body: corps });
        if (rep.error) {
            setErreurs(erreursParChamp(rep.error));
            setErreur(messageErreur(rep.error));
            return;
        }
        surFermer(f ? 'Fonctionnalité modifiée. Elle s\'applique à la prochaine ouverture de l\'application.' : 'Fonctionnalité créée.');
    }
    return (_jsxs("form", { className: "carte", onSubmit: enregistrer, noValidate: true, "aria-label": f ? 'Modifier la fonctionnalité' : 'Nouvelle fonctionnalité', children: [_jsx("h2", { className: "titre-carte", children: f ? 'Modifier la fonctionnalité' : 'Nouvelle fonctionnalité' }), erreur && _jsx(Alerte, { children: erreur }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Code", obligatoire: true, value: s.code, onChange: maj('code'), erreur: erreurs.code, disabled: !!f, maxLength: 40, aide: "Utilis\u00E9 dans le code de l'application ; non modifiable." }), _jsx(Champ, { libelle: "Libell\u00E9", obligatoire: true, value: s.libelle, onChange: maj('libelle'), erreur: erreurs.libelle, maxLength: 80 }), _jsx(Champ, { libelle: "Description", value: s.description, onChange: maj('description'), maxLength: 300, large: true }), _jsxs(Liste, { libelle: "Statut", value: s.actif ? 'ACTIF' : 'INACTIF', onChange: (e) => setS({ ...s, actif: e.target.value === 'ACTIF' }), children: [_jsx("option", { value: "ACTIF", children: "Activ\u00E9e" }), _jsx("option", { value: "INACTIF", children: "D\u00E9sactiv\u00E9e" })] }), _jsx(Champ, { libelle: "Version minimale", value: s.versionMin, onChange: maj('versionMin'), erreur: erreurs.versionMin, placeholder: "1.2.0", aide: "Vide : toutes les versions." }), _jsx(Champ, { libelle: "Part des t\u00E9l\u00E9phones (%)", inputMode: "numeric", obligatoire: true, value: s.pourcentage, onChange: maj('pourcentage'), erreur: erreurs.pourcentage, aide: "100 : tout le monde. 10 : d\u00E9ploiement progressif." }), _jsxs("fieldset", { className: "champ", children: [_jsx("legend", { children: "Plateformes" }), coche('android', 'Android'), coche('ios', 'iOS'), coche('web', 'Web'), erreurs.plateformes && _jsx("span", { className: "erreur-champ", children: erreurs.plateformes })] })] }), _jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => surFermer(), children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", children: "Enregistrer" })] })] }));
}
const versChamps = (p) => ({ buildMinimum: p?.buildMinimum?.toString() ?? '', buildConseille: p?.buildConseille?.toString() ?? '', lien: p?.lien ?? '' });
export function verifierSeuils(c) {
    const e = {};
    if (c.buildMinimum && !/^\d+$/.test(c.buildMinimum))
        e.buildMinimum = 'Nombre entier.';
    if (c.buildConseille && !/^\d+$/.test(c.buildConseille))
        e.buildConseille = 'Nombre entier.';
    if (!e.buildMinimum && !e.buildConseille && c.buildMinimum && c.buildConseille && Number(c.buildConseille) < Number(c.buildMinimum)) {
        e.buildConseille = 'Au moins le build minimum.';
    }
    if (c.lien.trim() && !/^https:\/\/\S+$/.test(c.lien.trim()))
        e.lien = 'Adresse https://…';
    return e;
}
/** Seuils de mise à jour de l'application installée (changements natifs, hors mises à jour silencieuses). */
export function MisesAJour() {
    const { api } = useSession();
    const [android, setAndroid] = useState(versChamps());
    const [ios, setIos] = useState(versChamps());
    const [dernieres, setDernieres] = useState({});
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    function remplir(s) {
        setAndroid(versChamps(s.android));
        setIos(versChamps(s.ios));
        setDernieres({ android: s.android.derniere ?? undefined, ios: s.ios.derniere ?? undefined });
    }
    useEffect(() => { api.client.GET('/application/mises-a-jour').then(({ data }) => { if (data)
        remplir(data); }); }, [api]);
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const e = {};
        for (const [k, v] of Object.entries(verifierSeuils(android)))
            e[`android.${k}`] = v;
        for (const [k, v] of Object.entries(verifierSeuils(ios)))
            e[`ios.${k}`] = v;
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        const corps = (c) => ({ buildMinimum: c.buildMinimum ? Number(c.buildMinimum) : null,
            buildConseille: c.buildConseille ? Number(c.buildConseille) : null, lien: c.lien.trim() || null });
        setEnvoi(true);
        const { data, error } = await api.client.PUT('/application/mises-a-jour', { body: { android: corps(android), ios: corps(ios) } });
        setEnvoi(false);
        if (error) {
            setErreurs(erreursParChamp(error));
            setErreur(messageErreur(error));
            return;
        }
        remplir(data);
        setSucces('Seuils enregistrés. Ils s\'appliquent à la prochaine ouverture de l\'application.');
    }
    const bloc = (nom, titre, c, set) => (_jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: titre }), _jsx("p", { className: "aide", children: dernieres[nom]
                    ? _jsxs(_Fragment, { children: ["Derni\u00E8re version publi\u00E9e sur Expo : build ", dernieres[nom].numero, " (", _jsx("a", { href: dernieres[nom].page, target: "_blank", rel: "noreferrer", children: "page d'installation" }), ")."] })
                    : 'Aucune version trouvée sur Expo (jeton absent du serveur, ou aucun build terminé).' }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: `Build minimum ${titre}`, inputMode: "numeric", value: c.buildMinimum, onChange: (e) => set({ ...c, buildMinimum: e.target.value }), erreur: erreurs[`${nom}.buildMinimum`], aide: "En dessous : \u00E9cran bloquant \u00AB Mettre \u00E0 jour \u00BB.", disabled: envoi }), _jsx(Champ, { libelle: `Build conseillé ${titre}`, inputMode: "numeric", value: c.buildConseille, onChange: (e) => set({ ...c, buildConseille: e.target.value }), erreur: erreurs[`${nom}.buildConseille`], aide: "En dessous : banni\u00E8re \u00AB Nouvelle version disponible \u00BB.", disabled: envoi }), _jsx(Champ, { libelle: `Lien de téléchargement ${titre}`, value: c.lien, onChange: (e) => set({ ...c, lien: e.target.value }), erreur: erreurs[`${nom}.lien`], placeholder: "https://\u2026", large: true, disabled: envoi, aide: "Vide (conseill\u00E9 pendant les tests) : \u00AB Mettre \u00E0 jour \u00BB ouvre la derni\u00E8re version Expo, propos\u00E9e d\u00E8s qu'elle est plus r\u00E9cente que le t\u00E9l\u00E9phone." })] })] }));
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Mises \u00E0 jour de l'application" }), _jsx("p", { className: "aide", children: "Les \u00E9crans et corrections arrivent seuls, en silence, \u00E0 chaque fusion sur main (mise \u00E0 jour OTA). Ces seuils ne servent qu'apr\u00E8s un changement natif qui exige d'installer un nouvel APK ou une nouvelle version iOS. Sans lien, la derni\u00E8re version publi\u00E9e sur Expo est propos\u00E9e automatiquement." })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), bloc('android', 'Android', android, setAndroid), bloc('ios', 'iOS', ios, setIos), _jsx("div", { className: "actions", children: _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : 'Enregistrer' }) })] })] }));
}
