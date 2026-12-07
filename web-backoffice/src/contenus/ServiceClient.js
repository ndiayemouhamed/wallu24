import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
/** « 77 123 45 67 », « 338001020 » ou « +221 33 800 10 20 » → « +221338001020 » ; vide si vide ; null si invalide. */
export function versInternational(saisie) {
    const t = saisie.trim();
    if (!t)
        return '';
    let chiffres = t.replace(/\D/g, '');
    if (t.startsWith('00'))
        chiffres = chiffres.slice(2);
    else if (!t.startsWith('+') && chiffres.length === 9)
        chiffres = `221${chiffres}`;
    const e164 = `+${chiffres}`;
    return /^\+[1-9][0-9]{7,14}$/.test(e164) ? e164 : null;
}
/** Coordonnées du service client affichées dans l'application (Paramètres › Service client). */
export function ServiceClient() {
    const { api } = useSession();
    const [telephone, setTelephone] = useState('');
    const [whatsapp, setWhatsapp] = useState('');
    const [horaires, setHoraires] = useState('');
    const [modifie, setModifie] = useState(null);
    const [erreurs, setErreurs] = useState({});
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    function remplir(a) {
        setTelephone(a.telephone ?? '');
        setWhatsapp(a.whatsapp ?? '');
        setHoraires(a.horaires ?? '');
        setModifie(a.modifieLe ?? null);
    }
    useEffect(() => { api.client.GET('/contenus/assistance').then(({ data }) => { if (data)
        remplir(data); }); }, [api]);
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        const tel = versInternational(telephone);
        const wa = versInternational(whatsapp);
        const e = {};
        if (tel === null)
            e.telephone = 'Numéro à 9 chiffres (33 800 10 20) ou au format international.';
        if (wa === null)
            e.whatsapp = 'Numéro à 9 chiffres (77 123 45 67) ou au format international.';
        if (horaires.trim().length > 120)
            e.horaires = '120 caractères au plus.';
        setErreurs(e);
        if (Object.keys(e).length) {
            setErreur('Certains champs sont à corriger.');
            return;
        }
        setEnvoi(true);
        const { data, error } = await api.client.PUT('/contenus/assistance', { body: { telephone: tel, whatsapp: wa, horaires: horaires.trim() } });
        setEnvoi(false);
        if (error) {
            setErreurs(erreursParChamp(error));
            setErreur(messageErreur(error));
            return;
        }
        remplir(data);
        setSucces("Coordonnées enregistrées. Elles s'affichent tout de suite dans l'application.");
    }
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Service client" }), _jsxs("p", { className: "aide", children: [modifie ? `Modifié le ${dateCourte(modifie)}. ` : '', "Affich\u00E9 dans l'application, rubrique Param\u00E8tres \u203A Service client. Un champ vide n'est pas affich\u00E9."] })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsx(Alerte, { children: erreur }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Coordonn\u00E9es" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "T\u00E9l\u00E9phone (appel)", inputMode: "tel", value: telephone, onChange: (e) => setTelephone(e.target.value), erreur: erreurs.telephone, aide: "Bouton \u00AB Appeler \u00BB", disabled: envoi }), _jsx(Champ, { libelle: "WhatsApp", inputMode: "tel", value: whatsapp, onChange: (e) => setWhatsapp(e.target.value), erreur: erreurs.whatsapp, aide: "Boutons \u00AB \u00C9crire sur WhatsApp \u00BB et \u00AB \u00CAtre rappel\u00E9 \u00BB", disabled: envoi }), _jsx(Champ, { libelle: "Horaires", value: horaires, onChange: (e) => setHoraires(e.target.value), erreur: erreurs.horaires, aide: "Ex. : du lundi au samedi, de 8 h \u00E0 20 h", maxLength: 120, large: true, disabled: envoi })] })] }), _jsx("div", { className: "actions", children: _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : 'Enregistrer' }) })] })] }));
}
