import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Carte, Definitions } from '../commun/composants';
import { BadgeSinistre } from './SinistresListe';
import { CONSTATS, horodatage, jour, nomAssure, TYPES, zones } from './outils';
/** Fiche d'un sinistre (maquette « BO · Fiche sinistre ») : déclaration, photos, contrat et suivi. */
export function SinistreFiche() {
    const { id } = useParams();
    const { api } = useSession();
    const [sinistre, setSinistre] = useState(null);
    const [introuvable, setIntrouvable] = useState(false);
    useEffect(() => {
        api.client.GET('/sinistres/{id}', { params: { path: { id: id } } }).then(({ data }) => {
            if (data)
                setSinistre(data);
            else
                setIntrouvable(true);
        });
    }, [api, id]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Sinistre introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/sinistres", children: "Revenir \u00E0 la liste" }) })] });
    if (!sinistre)
        return _jsx("p", { className: "aide", "aria-busy": "true", children: "Chargement\u2026" });
    const s = sinistre;
    const tiers = s.tiers ? [s.tiers.immatriculation, s.tiers.assureur, s.tiers.conducteur, s.tiers.telephone].filter(Boolean).join(' · ') : 'Non';
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/sinistres", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Sinistres"] }), _jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsxs("h1", { className: "titre-page titre-sinistre", children: [_jsx("span", { className: "code", children: s.numero }), _jsx(BadgeSinistre, { statut: s.statut })] }), _jsxs("p", { className: "aide", children: ["D\u00E9clar\u00E9 dans l'application le ", horodatage(s.declareLe)] })] }) }), _jsxs("div", { className: "colonnes", children: [_jsxs("div", { className: "colonne", children: [_jsx(Carte, { titre: "Ce qui s'est pass\u00E9", children: _jsx(Definitions, { lignes: [['Type', TYPES[s.type]], ['Quand', `${jour(s.date)} à ${s.heure}`], ['Où', s.position ? _jsxs(_Fragment, { children: [s.lieu, " \u00B7 ", _jsx("a", { href: `https://www.openstreetmap.org/?mlat=${s.position.latitude}&mlon=${s.position.longitude}#map=17/${s.position.latitude}/${s.position.longitude}`, target: "_blank", rel: "noreferrer", children: "Voir sur la carte" })] }) : s.lieu], ...(s.circonstances ? [['En quelques mots', s.circonstances]] : [])] }) }), _jsx(Carte, { titre: "Les personnes", children: _jsx(Definitions, { lignes: [
                                        ['Assuré', _jsxs(_Fragment, { children: [nomAssure(s), " \u00B7 ", _jsx("a", { href: `tel:${s.assure.telephone}`, children: s.assure.telephone })] })],
                                        ['Conducteur', s.conducteur ? [s.conducteur.nom, s.conducteur.telephone, s.conducteur.numeroPermis && `permis ${s.conducteur.numeroPermis}`].filter(Boolean).join(' · ') : "L'assuré"],
                                        ['Autre véhicule', tiers], ['Blessés', s.blesses ? 'Oui' : 'Non'], ['Constat', CONSTATS[s.constat]],
                                        ['Témoin', s.temoins.length ? s.temoins.map((t) => [t.nom, t.telephone].filter(Boolean).join(' · ')).join(' ; ') : 'Aucun'],
                                    ] }) }), _jsxs(Carte, { titre: "D\u00E9g\u00E2ts", children: [_jsx(Definitions, { lignes: [['Endroits', zones(s.zones)]] }), s.photos.length ? _jsx("div", { className: "photos", children: s.photos.map((p, i) => _jsx(Photo, { sinistre: s.id, photo: p.id, numero: i + 1 }, p.id)) })
                                        : _jsx("p", { className: "aide", children: "Aucune photo envoy\u00E9e." })] })] }), _jsxs("div", { className: "colonne", children: [_jsx(Carte, { titre: "Contrat", children: _jsx(Definitions, { lignes: [['Numéro', _jsx("span", { className: "code", children: s.contrat.numero })], ['Compagnie', s.contrat.compagnie.nom], ['Véhicule', _jsx("span", { className: "code", children: s.contrat.immatriculation })]] }) }), _jsx(Suivi, { sinistre: s, surMaj: setSinistre })] })] })] }));
}
/** Les photos demandent le jeton : elles passent par un blob. */
function Photo({ sinistre, photo, numero }) {
    const { api } = useSession();
    const [url, setUrl] = useState(null);
    useEffect(() => {
        let lien = null;
        api.client.GET('/sinistres/{id}/photos/{photo}', { params: { path: { id: sinistre, photo } }, parseAs: 'blob' }).then(({ data }) => {
            if (data) {
                lien = URL.createObjectURL(data);
                setUrl(lien);
            }
        });
        return () => { if (lien)
            URL.revokeObjectURL(lien); };
    }, [api, sinistre, photo]);
    return url
        ? _jsx("a", { href: url, target: "_blank", rel: "noreferrer", className: "photo", "aria-label": `Photo ${numero} en grand`, children: _jsx("img", { src: url, alt: `Photo ${numero} du sinistre` }) })
        : _jsx("span", { className: "photo", "aria-label": `Photo ${numero}, chargement` });
}
function Suivi({ sinistre, surMaj }) {
    const { api } = useSession();
    const [statut, setStatut] = useState('EN_COURS');
    const [message, setMessage] = useState('');
    const [erreur, setErreur] = useState(null);
    const [erreurs, setErreurs] = useState({});
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    async function enregistrer(e) {
        e.preventDefault();
        setErreur(null);
        setSucces(null);
        setErreurs({});
        if (statut === sinistre.statut && !message.trim()) {
            setErreurs({ message: 'Écrivez un message ou changez le statut.' });
            return;
        }
        setEnvoi(true);
        const { data, error } = await api.client.POST('/sinistres/{id}/suivi', { params: { path: { id: sinistre.id } }, body: { statut, message: message.trim() || null } });
        setEnvoi(false);
        if (error) {
            const p = error;
            setErreurs(erreursParChamp(p));
            setErreur(messageErreur(p));
            return;
        }
        surMaj(data);
        setMessage('');
        setSucces(data.statut === 'CLOS' ? 'Sinistre clos. Le client voit le message dans l\'application.' : 'Suivi enregistré. Le client le voit dans l\'application.');
    }
    return (_jsxs("section", { className: "carte", "aria-labelledby": "titre-suivi", children: [_jsx("h2", { id: "titre-suivi", className: "titre-carte", children: "Suivi" }), _jsxs("ol", { className: "historique", children: [_jsxs("li", { children: [_jsx("span", { className: "puce declaree", "aria-hidden": "true" }), _jsxs("span", { className: "double", children: ["D\u00E9clar\u00E9 par le client", _jsx("small", { children: horodatage(sinistre.declareLe) })] })] }), sinistre.suivi.map((e, i) => (_jsxs("li", { children: [_jsx("span", { className: `puce ${e.statut === 'CLOS' ? 'close' : ''}`, "aria-hidden": "true" }), _jsxs("span", { className: "double", children: [e.statut === 'CLOS' ? `Clos par ${e.auteur}` : i === 0 || sinistre.suivi[i - 1].statut !== 'EN_COURS' ? `Pris en charge par ${e.auteur}` : `Message de ${e.auteur}`, _jsx("small", { children: horodatage(e.le) }), e.message && _jsxs("span", { className: "message-client", children: ["Message au client : ", e.message] })] })] }, i)))] }), succes && _jsx(Alerte, { type: "succes", children: succes }), sinistre.statut === 'CLOS' ? _jsx("p", { className: "aide", children: "Ce sinistre est clos : il ne change plus." }) : (_jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire-suivi", children: [erreur && _jsx(Alerte, { children: erreur }), _jsxs("fieldset", { children: [_jsx("legend", { children: "Nouveau statut" }), _jsx("div", { className: "choix-statut", children: [['EN_COURS', 'En cours'], ['CLOS', 'Clos']].map(([v, l]) => (_jsxs("label", { className: statut === v ? 'choisi' : '', children: [_jsx("input", { type: "radio", name: "statut", value: v, checked: statut === v, onChange: () => setStatut(v) }), l] }, v))) })] }), _jsxs("div", { className: "champ", children: [_jsx("label", { htmlFor: "message-client", children: "Message au client" }), _jsx("span", { className: "aide-champ", id: "aide-message", children: "Visible dans l'application, sous la d\u00E9claration" }), _jsx("textarea", { id: "message-client", "aria-describedby": "aide-message", rows: 3, maxLength: 500, value: message, className: erreurs.message ? 'invalide' : undefined, onChange: (e) => { setMessage(e.target.value); setErreurs({}); } }), erreurs.message && _jsx("span", { className: "erreur-champ", role: "alert", children: erreurs.message })] }), _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : 'Enregistrer le suivi' })] }))] }));
}
