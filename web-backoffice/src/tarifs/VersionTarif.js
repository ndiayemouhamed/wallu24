import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { BadgeVersion } from './TarifsListe';
import { ENERGIES, fractionVersPourcent, lignesModele, lireModeleRc, montantFcfa, pourcentVersFraction, trier, } from './modeleRc';
const ENGINS = [['MOTO', 'Moto, scooter'], ['TRIPORTEUR', 'Triporteur']];
/** Tranches par engin puis cylindrée croissante. */
export const trierMoto = (t) => [...t].sort((x, y) => x.engin.localeCompare(y.engin) || x.de - y.de);
const METHODES = [
    ['POURCENT_VALEUR_DECLAREE', '% de la valeur déclarée'], ['POURCENT_VALEUR_NEUVE', '% de la valeur à neuf'],
    ['PLAGES_PUISSANCE', 'Montant selon la puissance'], ['POURCENT_CAPITAL_PLAFONNE', '% d\'un capital plafonné'], ['MONTANT_FIXE', 'Montant fixe'],
];
/** « 1-10 : 15000 ; 11-15 : 25000 ; 16- : 35000 » ↔ plages d'une règle. */
export function lirePlagesTexte(texte) {
    const morceaux = texte.split(';').map((m) => m.trim()).filter(Boolean);
    const plages = [];
    for (const m of morceaux) {
        const r = /^(\d+)\s*-\s*(\d*)\s*:\s*(\d[\d\s]*)$/.exec(m);
        if (!r)
            return null;
        plages.push({ de: Number(r[1]), a: r[2] ? Number(r[2]) : null, montant: Number(r[3].replace(/\s/g, '')) });
    }
    return plages.length ? plages : null;
}
export const ecrirePlagesTexte = (p) => (p ?? []).map((x) => `${x.de}-${x.a ?? ''} : ${x.montant}`).join(' ; ');
/** Brouillon ou version d'un tarif : barème RC, autres garanties, taxes et frais, contrôle et publication. */
export function VersionTarif() {
    const { id } = useParams();
    const { api, etat } = useSession();
    const navigate = useNavigate();
    const [version, setVersion] = useState(null);
    const [nom, setNom] = useState('');
    const [rc, setRc] = useState([]);
    const [regles, setRegles] = useState([]);
    const [frais, setFrais] = useState([]);
    const [moto, setMoto] = useState([]);
    const [commentaire, setCommentaire] = useState('');
    const [modifie, setModifie] = useState(false);
    const [onglet, setOnglet] = useState('rc');
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const [introuvable, setIntrouvable] = useState(false);
    function remplir(v) {
        setVersion(v);
        setRc(trier(v.rc));
        setRegles(v.regles);
        setFrais([...v.frais].sort((a, b) => a.ordre - b.ordre));
        setMoto(trierMoto(v.rcMoto ?? []));
        setCommentaire(v.commentaire ?? '');
        setModifie(false);
    }
    useEffect(() => {
        api.client.GET('/tarifs/versions/{id}', { params: { path: { id: id } } }).then(({ data }) => {
            if (!data) {
                setIntrouvable(true);
                return;
            }
            remplir(data);
            api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: data.compagnie } } }).then((r) => setNom(r.data?.nom ?? data.compagnie));
        });
    }, [api, id]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Version introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/tarifs", children: "Revenir aux tarifs" }) })] });
    if (!version)
        return _jsx("p", { className: "aide", "aria-busy": "true", children: "Chargement\u2026" });
    const modifiable = version.statut === 'BROUILLON' && etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
    const changer = (f) => (v) => { f(v); setModifie(true); setSucces(null); };
    async function enregistrer() {
        setErreur(null);
        setSucces(null);
        setEnvoi(true);
        const { data, error } = await api.client.PUT('/tarifs/versions/{id}', {
            params: { path: { id: id } },
            body: { commentaire: commentaire.trim() || null, rc, regles, frais: frais.map((f, i) => ({ ...f, ordre: i + 1 })), rcMoto: moto, version: version.version },
        });
        setEnvoi(false);
        if (error) {
            const p = error;
            setErreur({ texte: messageErreur(p), details: (p.erreurs ?? []).map((e) => `${libelleChamp(e.champ)} : ${e.message}`) });
            return false;
        }
        remplir(data);
        setSucces('Brouillon enregistré. Relancez la simulation de contrôle avant de publier.');
        return true;
    }
    async function abandonner() {
        const { error } = await api.client.DELETE('/tarifs/versions/{id}', { params: { path: { id: id } } });
        if (error) {
            setErreur({ texte: messageErreur(error), details: [] });
            return;
        }
        navigate(`/tarifs/${version.compagnie}`);
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: `/tarifs/${version.compagnie}`, className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Tarifs \u00B7 ", nom] }), _jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsxs("h1", { className: "titre-page", children: [nom, " \u00B7 version n\u00B0 ", version.numero] }), _jsxs("p", { className: "aide", children: [_jsx(BadgeVersion, { statut: version.statut }), version.publieLe && _jsxs(_Fragment, { children: [" \u00B7 publi\u00E9e le ", dateCourte(version.publieLe), version.publiePar && ` par ${version.publiePar}`] })] })] }), modifiable && (_jsxs("div", { className: "actions", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => void abandonner(), children: "Abandonner" }), _jsx("button", { type: "button", className: "bouton principal", disabled: !modifie || envoi, onClick: () => void enregistrer(), children: envoi ? 'Enregistrement…' : 'Enregistrer le brouillon' })] }))] }), erreur && _jsxs(Alerte, { children: [erreur.texte, erreur.details.length > 0 && _jsx("ul", { children: erreur.details.slice(0, 20).map((d) => _jsx("li", { children: d }, d)) })] }), succes && _jsx(Alerte, { type: "succes", children: succes }), modifiable && (_jsxs("label", { className: "champ commentaire-version", children: ["Commentaire", _jsx("input", { value: commentaire, maxLength: 500, onChange: (e) => changer(setCommentaire)(e.target.value), placeholder: "Ex. hausse de la RC au 1er janvier" })] })), _jsx("div", { role: "tablist", "aria-label": "Contenu du tarif", className: "segments onglets", children: [['rc', 'Barème RC par puissance (CV)'], ['moto', 'Barème RC par cylindrée (cm³)'], ['regles', 'Autres garanties'], ['frais', 'Taxes et frais'], ['controle', 'Contrôle et publication']].map(([o, l]) => (_jsx("button", { type: "button", role: "tab", "aria-selected": onglet === o, "aria-pressed": onglet === o, onClick: () => setOnglet(o), children: l }, o))) }), onglet === 'rc' && _jsx(BaremeRc, { plages: rc, modifiable: modifiable, surChange: changer(setRc) }), onglet === 'moto' && _jsx(BaremeMoto, { tranches: moto, modifiable: modifiable, surChange: changer(setMoto) }), onglet === 'regles' && _jsx(ReglesGaranties, { regles: regles, modifiable: modifiable, surChange: changer(setRegles) }), onglet === 'frais' && _jsx(TaxesFrais, { frais: frais, modifiable: modifiable, surChange: changer(setFrais) }), onglet === 'controle' && _jsx(ControlePublication, { version: version, modifie: modifie, modifiable: modifiable, surPublie: remplir })] }));
}
function libelleChamp(champ) {
    const r = /^(rc|rcMoto|regles|frais)\[(\d+)\]$/.exec(champ);
    if (!r)
        return champ;
    const nature = { rc: 'Barème RC par puissance, plage', rcMoto: 'Barème RC par cylindrée, tranche', regles: 'Autres garanties, règle', frais: 'Taxes et frais, ligne' }[r[1]];
    return `${nature} ${Number(r[2]) + 1}`;
}
// ---------- Barème RC par puissance (CV) : CAT1 à CAT4 ----------
/** Les motos (CAT5) ont leur propre barème par cylindrée. */
const CATEGORIES_CV = ['CAT1', 'CAT2', 'CAT3', 'CAT4'];
function BaremeRc({ plages, modifiable, surChange }) {
    const [refus, setRefus] = useState([]);
    const [message, setMessage] = useState(null);
    const fichier = useRef(null);
    async function importer(f) {
        setRefus([]);
        setMessage(null);
        try {
            const lignes = await readSheet(f);
            const { plages: lues, refus: r } = lireModeleRc(lignes);
            setRefus(r);
            if (r.length === 0) {
                surChange(trier(lues));
                setMessage(`${lues.length} plages importées. Enregistrez le brouillon puis lancez le contrôle.`);
            }
        }
        catch {
            setRefus([{ ligne: 0, message: 'Fichier illisible : utilisez le modèle Excel (.xlsx).' }]);
        }
        if (fichier.current)
            fichier.current.value = '';
    }
    const maj = (i, champ, valeur) => surChange(plages.map((p, j) => (j === i ? { ...p, [champ]: valeur } : p)));
    return (_jsxs("section", { className: "carte large", "aria-label": "Bar\u00E8me RC par puissance (CV)", children: [_jsxs("div", { className: "ligne-actions", children: [_jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => void writeXlsxFile(lignesModele(plages)).toFile('modele-bareme-rc-walloo24.xlsx'), children: [_jsx(Icone, { nom: "envoi", taille: 18 }), "T\u00E9l\u00E9charger le mod\u00E8le Excel"] }), modifiable && (_jsxs("label", { className: "bouton secondaire petit", children: ["Importer un fichier Excel", _jsx("input", { ref: fichier, type: "file", accept: ".xlsx", className: "visuellement-cache", onChange: (e) => { const f = e.target.files?.[0]; if (f)
                                    void importer(f); } })] })), modifiable && _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => surChange([...plages, { categorie: 'CAT1', energie: 'ESSENCE', remorque: false, de: 1, a: 50, montant: 1 }]), children: [_jsx(Icone, { nom: "plus", taille: 18 }), "Ajouter une plage"] })] }), message && _jsx(Alerte, { type: "succes", children: message }), refus.length > 0 && _jsxs(Alerte, { children: ["Import refus\u00E9 : ", refus.length, " ligne", refus.length > 1 ? 's' : '', " \u00E0 corriger.", _jsx("ul", { children: refus.slice(0, 20).map((r) => _jsxs("li", { children: ["Ligne ", r.ligne, " : ", r.message] }, r.ligne + r.message)) })] }), _jsxs("div", { className: "tableau-cadre", children: [_jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Cat\u00E9gorie" }), _jsx("th", { scope: "col", children: "\u00C9nergie" }), _jsx("th", { scope: "col", children: "Remorque" }), _jsx("th", { scope: "col", children: "De (CV)" }), _jsx("th", { scope: "col", children: "\u00C0 (CV)" }), _jsx("th", { scope: "col", className: "droite", children: "Prime annuelle (FCFA)" }), modifiable && _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Supprimer" }) })] }) }), _jsx("tbody", { children: plages.map((p, i) => (_jsxs("tr", { children: [_jsx("td", { children: modifiable ? _jsx("select", { "aria-label": `Catégorie, plage ${i + 1}`, value: p.categorie, onChange: (e) => maj(i, 'categorie', e.target.value), children: CATEGORIES_CV.map((c) => _jsx("option", { children: c }, c)) }) : p.categorie }), _jsx("td", { children: modifiable ? _jsx("select", { "aria-label": `Énergie, plage ${i + 1}`, value: p.energie, onChange: (e) => maj(i, 'energie', e.target.value), children: ENERGIES.map(([v, l]) => _jsx("option", { value: v, children: l }, v)) }) : ENERGIES.find(([v]) => v === p.energie)?.[1] }), _jsx("td", { children: modifiable ? _jsx("input", { type: "checkbox", "aria-label": `Remorque, plage ${i + 1}`, checked: p.remorque, onChange: (e) => maj(i, 'remorque', e.target.checked) }) : p.remorque ? 'Oui' : 'Non' }), _jsx("td", { children: modifiable ? _jsx("input", { className: "nombre", inputMode: "numeric", "aria-label": `De, plage ${i + 1}`, value: p.de, onChange: (e) => maj(i, 'de', Number(e.target.value) || 0) }) : p.de }), _jsx("td", { children: modifiable ? _jsx("input", { className: "nombre", inputMode: "numeric", "aria-label": `À, plage ${i + 1}`, value: p.a, onChange: (e) => maj(i, 'a', Number(e.target.value) || 0) }) : p.a }), _jsx("td", { className: "droite chiffres", children: modifiable ? _jsx("input", { className: "nombre large", inputMode: "numeric", "aria-label": `Prime, plage ${i + 1}`, value: p.montant, onChange: (e) => maj(i, 'montant', Number(e.target.value.replace(/\s/g, '')) || 0) }) : p.montant.toLocaleString('fr-FR') }), modifiable && _jsx("td", { children: _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer la plage ${i + 1}`, onClick: () => surChange(plages.filter((_, j) => j !== i)), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) }) })] }, i))) })] }), plages.length === 0 && _jsx("p", { className: "vide", children: "Bar\u00E8me vide : importez le mod\u00E8le Excel rempli." })] })] }));
}
// ---------- Barème RC par cylindrée (cm³) : CAT5 ----------
/**
 * RC moto (catégorie 5) : prime annuelle par engin et tranche de cylindrée (cm³). Pour chaque engin,
 * les tranches partent de 1 cm³, se suivent sans trou et la dernière est sans limite (« À » vide).
 */
function BaremeMoto({ tranches, modifiable, surChange }) {
    const maj = (i, champ, valeur) => surChange(tranches.map((t, j) => (j === i ? { ...t, [champ]: valeur } : t)));
    const ajouter = (engin) => {
        const memes = tranches.filter((t) => t.engin === engin);
        const derniere = memes[memes.length - 1];
        const de = derniere ? (derniere.a ?? derniere.de) + 1 : 1;
        surChange(trierMoto([...tranches, { engin, de, a: null, montant: 1 }]));
    };
    return (_jsxs("section", { className: "carte large", "aria-label": "Bar\u00E8me RC par cylindr\u00E9e (cm\u00B3)", children: [_jsx("p", { className: "aide", children: "Prime annuelle de la responsabilit\u00E9 civile des motos, scooters et triporteurs (cat\u00E9gorie 5), selon la cylindr\u00E9e inscrite sur la carte grise. Pour chaque engin : tranches de 1 cm\u00B3 \u00E0 la derni\u00E8re, sans trou ; \u00AB \u00C0 \u00BB vide = sans limite. Sans tranche, la compagnie n'assure pas les motos." }), modifiable && (_jsx("div", { className: "ligne-actions", children: ENGINS.map(([e, l]) => _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => ajouter(e), children: [_jsx(Icone, { nom: "plus", taille: 18 }), "Tranche ", l.toLowerCase()] }, e)) })), _jsxs("div", { className: "tableau-cadre", children: [_jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Engin" }), _jsx("th", { scope: "col", children: "De (cm\u00B3)" }), _jsx("th", { scope: "col", children: "\u00C0 (cm\u00B3)" }), _jsx("th", { scope: "col", className: "droite", children: "Prime annuelle (FCFA)" }), modifiable && _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Supprimer" }) })] }) }), _jsx("tbody", { children: tranches.map((t, i) => (_jsxs("tr", { children: [_jsx("td", { children: modifiable ? _jsx("select", { "aria-label": `Engin, tranche ${i + 1}`, value: t.engin, onChange: (e) => maj(i, 'engin', e.target.value), children: ENGINS.map(([v, l]) => _jsx("option", { value: v, children: l }, v)) }) : ENGINS.find(([v]) => v === t.engin)?.[1] }), _jsx("td", { children: modifiable ? _jsx("input", { className: "nombre", inputMode: "numeric", "aria-label": `De, tranche ${i + 1}`, value: t.de, onChange: (e) => maj(i, 'de', Number(e.target.value) || 0) }) : t.de }), _jsx("td", { children: modifiable
                                                ? _jsx("input", { className: "nombre", inputMode: "numeric", "aria-label": `À, tranche ${i + 1}`, placeholder: "\u221E", title: "Vide : sans limite", value: t.a ?? '', onChange: (e) => maj(i, 'a', e.target.value.trim() === '' ? null : Number(e.target.value) || 0) })
                                                : t.a ?? 'sans limite' }), _jsx("td", { className: "droite chiffres", children: modifiable ? _jsx("input", { className: "nombre large", inputMode: "numeric", "aria-label": `Prime, tranche ${i + 1}`, value: t.montant, onChange: (e) => maj(i, 'montant', Number(e.target.value.replace(/\s/g, '')) || 0) }) : t.montant.toLocaleString('fr-FR') }), modifiable && _jsx("td", { children: _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer la tranche ${i + 1}`, onClick: () => surChange(tranches.filter((_, j) => j !== i)), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) }) })] }, i))) })] }), tranches.length === 0 && _jsx("p", { className: "vide", children: "Aucune tranche : cette compagnie n'assure pas les motos." })] })] }));
}
// ---------- Autres garanties ----------
function ReglesGaranties({ regles, modifiable, surChange }) {
    const maj = (i, r) => surChange(regles.map((x, j) => (j === i ? r : x)));
    const triees = regles.map((r, i) => ({ r, i })).sort((a, b) => a.r.categorie.localeCompare(b.r.categorie) || a.r.garantie.localeCompare(b.r.garantie));
    return (_jsxs("section", { className: "carte large", "aria-label": "Autres garanties", children: [_jsx("p", { className: "aide", children: "Taux en pourcentage (0,21 = 0,21 %), montants en FCFA par an. Sans r\u00E8gle, la garantie est \u00AB non disponible \u00BB pour la cat\u00E9gorie." }), modifiable && _jsx("div", { className: "ligne-actions", children: _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => surChange([...regles, { categorie: 'CAT1', garantie: 'VOL', methode: 'MONTANT_FIXE', montant: 0 }]), children: [_jsx(Icone, { nom: "plus", taille: 18 }), "Ajouter une r\u00E8gle"] }) }), _jsx("div", { className: "tableau-cadre", children: _jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Cat\u00E9gorie" }), _jsx("th", { scope: "col", children: "Garantie" }), _jsx("th", { scope: "col", children: "M\u00E9thode" }), _jsx("th", { scope: "col", children: "Param\u00E8tres" }), modifiable && _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Supprimer" }) })] }) }), _jsx("tbody", { children: triees.map(({ r, i }) => (_jsxs("tr", { children: [_jsx("td", { children: modifiable ? _jsx("select", { "aria-label": `Catégorie, règle ${i + 1}`, value: r.categorie, onChange: (e) => maj(i, { ...r, categorie: e.target.value }), children: ['CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'].map((c) => _jsx("option", { children: c }, c)) }) : r.categorie }), _jsx("td", { children: modifiable ? _jsx("input", { className: "nombre", "aria-label": `Garantie, règle ${i + 1}`, value: r.garantie, onChange: (e) => maj(i, { ...r, garantie: e.target.value.toUpperCase() }) }) : _jsx("span", { className: "code", children: r.garantie }) }), _jsx("td", { children: modifiable ? _jsx("select", { "aria-label": `Méthode, règle ${i + 1}`, value: r.methode, onChange: (e) => maj(i, { categorie: r.categorie, garantie: r.garantie, methode: e.target.value }), children: METHODES.map(([v, l]) => _jsx("option", { value: v, children: l }, v)) }) : METHODES.find(([v]) => v === r.methode)?.[1] }), _jsx("td", { children: _jsx(ParametresRegle, { regle: r, modifiable: modifiable, numero: i + 1, surChange: (n) => maj(i, n) }) }), modifiable && _jsx("td", { children: _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer la règle ${i + 1}`, onClick: () => surChange(regles.filter((_, j) => j !== i)), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) }) })] }, i))) })] }) })] }));
}
function ParametresRegle({ regle, modifiable, numero, surChange }) {
    const [plages, setPlages] = useState(ecrirePlagesTexte(regle.plages));
    const montant = (champ, libelle) => (_jsxs("label", { className: "parametre", children: [libelle, modifiable ? _jsx("input", { className: "nombre large", inputMode: "numeric", value: regle[champ] ?? '', onChange: (e) => {
                    const t = e.target.value.replace(/\s/g, '');
                    surChange({ ...regle, [champ]: t === '' ? null : Number(t) });
                } }) : _jsx("strong", { children: montantFcfa(regle[champ]) })] }));
    const taux = (champ, libelle) => (_jsxs("label", { className: "parametre", children: [libelle, " (%)", modifiable ? _jsx("input", { className: "nombre", inputMode: "decimal", defaultValue: fractionVersPourcent(regle[champ]), onBlur: (e) => {
                    const f = pourcentVersFraction(e.target.value);
                    if (f !== null)
                        surChange({ ...regle, [champ]: f });
                } }) : _jsxs("strong", { children: [fractionVersPourcent(regle[champ]), " %"] })] }));
    switch (regle.methode) {
        case 'POURCENT_VALEUR_DECLAREE':
        case 'POURCENT_VALEUR_NEUVE':
            return _jsxs("div", { className: "parametres", children: [taux('taux', 'Taux'), montant('minimum', 'Minimum'), montant('maximum', 'Maximum')] });
        case 'POURCENT_CAPITAL_PLAFONNE':
            return _jsxs("div", { className: "parametres", children: [taux('taux', 'Taux'), montant('plafond', 'Plafond'), taux('partValeurDeclaree', 'Part de la valeur déclarée')] });
        case 'MONTANT_FIXE':
            return _jsx("div", { className: "parametres", children: montant('montant', 'Montant') });
        default:
            return modifiable ? (_jsxs("label", { className: "parametre large", children: ["Plages (CV : montant)", _jsx("input", { "aria-label": `Plages, règle ${numero}`, value: plages, placeholder: "1-10 : 15000 ; 11-15 : 25000 ; 16- : 35000", onChange: (e) => {
                            setPlages(e.target.value);
                            const p = lirePlagesTexte(e.target.value);
                            if (p)
                                surChange({ ...regle, plages: p });
                        } })] })) : _jsx("span", { children: ecrirePlagesTexte(regle.plages) });
    }
}
// ---------- Taxes et frais ----------
function TaxesFrais({ frais, modifiable, surChange }) {
    const maj = (i, f) => surChange(frais.map((x, j) => (j === i ? f : x)));
    const deplacer = (i, d) => { const l = [...frais]; [l[i], l[i + d]] = [l[i + d], l[i]]; surChange(l); };
    return (_jsxs("section", { className: "carte large", "aria-label": "Taxes et frais", children: [_jsx("p", { className: "aide", children: "Calcul\u00E9s dans cet ordre. Base d'un taux : RC (prime RC), GARANTIES (total des garanties) ou CUMUL (garanties et frais pr\u00E9c\u00E9dents). Ex. co\u00FBt de police 15 000, taxe 10 % du cumul, FGA 2,5 % de la RC." }), modifiable && _jsx("div", { className: "ligne-actions", children: _jsxs("button", { type: "button", className: "bouton secondaire petit", onClick: () => surChange([...frais, { ordre: frais.length + 1, code: '', libelle: '', type: 'MONTANT', tauxPourcent: null, base: null, montant: 0 }]), children: [_jsx(Icone, { nom: "plus", taille: 18 }), "Ajouter un frais"] }) }), _jsx("div", { className: "tableau-cadre", children: _jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Ordre" }), _jsx("th", { scope: "col", children: "Code" }), _jsx("th", { scope: "col", children: "Libell\u00E9" }), _jsx("th", { scope: "col", children: "Type" }), _jsx("th", { scope: "col", children: "Valeur" }), modifiable && _jsx("th", { scope: "col", children: _jsx("span", { className: "visuellement-cache", children: "Actions" }) })] }) }), _jsx("tbody", { children: frais.map((f, i) => (_jsxs("tr", { children: [_jsx("td", { className: "chiffres", children: i + 1 }), _jsx("td", { children: modifiable ? _jsx("input", { className: "nombre large", "aria-label": `Code, frais ${i + 1}`, value: f.code, onChange: (e) => maj(i, { ...f, code: e.target.value.toUpperCase() }) }) : _jsx("span", { className: "code", children: f.code }) }), _jsx("td", { children: modifiable ? _jsx("input", { "aria-label": `Libellé, frais ${i + 1}`, value: f.libelle, onChange: (e) => maj(i, { ...f, libelle: e.target.value }) }) : f.libelle }), _jsx("td", { children: modifiable ? (_jsxs("select", { "aria-label": `Type, frais ${i + 1}`, value: f.type, onChange: (e) => maj(i, e.target.value === 'TAUX'
                                                ? { ...f, type: 'TAUX', montant: null, tauxPourcent: '0', base: 'CUMUL' } : { ...f, type: 'MONTANT', montant: 0, tauxPourcent: null, base: null }), children: [_jsx("option", { value: "MONTANT", children: "Montant fixe" }), _jsx("option", { value: "TAUX", children: "Taux" })] })) : f.type === 'TAUX' ? 'Taux' : 'Montant fixe' }), _jsx("td", { children: f.type === 'TAUX' ? (_jsxs("span", { className: "parametres", children: [modifiable ? _jsx("input", { className: "nombre", inputMode: "decimal", "aria-label": `Taux en %, frais ${i + 1}`, value: (f.tauxPourcent ?? '').replace('.', ','), onChange: (e) => maj(i, { ...f, tauxPourcent: e.target.value.replace(',', '.') }) }) : _jsx("strong", { children: (f.tauxPourcent ?? '').replace('.', ',') }), " % de", modifiable ? _jsxs("select", { "aria-label": `Base, frais ${i + 1}`, value: f.base ?? 'CUMUL', onChange: (e) => maj(i, { ...f, base: e.target.value }), children: [_jsx("option", { children: "RC" }), _jsx("option", { children: "GARANTIES" }), _jsx("option", { children: "CUMUL" })] }) : _jsx("strong", { children: f.base })] })) : modifiable ? _jsx("input", { className: "nombre large", inputMode: "numeric", "aria-label": `Montant, frais ${i + 1}`, value: f.montant ?? 0, onChange: (e) => maj(i, { ...f, montant: Number(e.target.value.replace(/\s/g, '')) || 0 }) }) : montantFcfa(f.montant) }), modifiable && (_jsxs("td", { className: "actions-ligne", children: [_jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Monter le frais ${i + 1}`, disabled: i === 0, onClick: () => deplacer(i, -1), children: "\u2191" }), _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Descendre le frais ${i + 1}`, disabled: i === frais.length - 1, onClick: () => deplacer(i, 1), children: "\u2193" }), _jsx("button", { type: "button", className: "bouton secondaire petit", "aria-label": `Supprimer le frais ${i + 1}`, onClick: () => surChange(frais.filter((_, j) => j !== i)), children: _jsx(Icone, { nom: "corbeille", taille: 16 }) })] }))] }, i))) })] }) })] }));
}
// ---------- Contrôle et publication ----------
function ControlePublication({ version, modifie, modifiable, surPublie }) {
    const { api } = useSession();
    const [controle, setControle] = useState(version.controle ?? null);
    const [confirme, setConfirme] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    if (version.statut !== 'BROUILLON') {
        const d = version.differences;
        return (_jsxs("section", { className: "carte large", children: [_jsx("h2", { className: "titre-carte", children: "Changements publi\u00E9s" }), d ? _jsxs(_Fragment, { children: [_jsxs("p", { children: ["Plages RC (Auto et moto) : ", d.rc, " \u00B7 r\u00E8gles : ", d.regles, " \u00B7 frais : ", d.frais] }), d.details.length > 0 && _jsx("ul", { className: "liste-puces", children: d.details.map((x) => _jsx("li", { children: x }, x)) })] }) : _jsx("p", { className: "aide", children: "Aucun r\u00E9sum\u00E9." })] }));
    }
    async function controler() {
        setErreur(null);
        setEnvoi(true);
        const { data, error } = await api.client.POST('/tarifs/versions/{id}/controle', { params: { path: { id: version.id } } });
        setEnvoi(false);
        if (error) {
            setErreur(messageErreur(error));
            return;
        }
        setControle(data);
        setConfirme(false);
    }
    async function publier() {
        setErreur(null);
        setEnvoi(true);
        const { data, error } = await api.client.POST('/tarifs/versions/{id}/publication', {
            params: { path: { id: version.id } }, body: { confirmerEcart: confirme, version: version.version },
        });
        setEnvoi(false);
        if (error) {
            setErreur(error.detail ?? messageErreur(error));
            return;
        }
        surPublie(data);
    }
    const publiable = !!controle && controle.bloquants.length === 0 && !modifie && (!controle.confirmationRequise || confirme);
    return (_jsxs("section", { className: "carte large", "aria-label": "Contr\u00F4le et publication", children: [_jsx("p", { className: "aide", children: "La simulation de contr\u00F4le v\u00E9rifie les bar\u00E8mes (plages de 1 \u00E0 50 CV sans trou ni chevauchement, toutes les \u00E9nergies ; tranches moto de 1 cm\u00B3 \u00E0 \u00AB sans limite \u00BB) et compare les primes de v\u00E9hicules et de motos tests \u00E0 la version publi\u00E9e. Au-del\u00E0 de 10 % d'\u00E9cart, une confirmation est demand\u00E9e." }), modifie && _jsx(Alerte, { children: "Enregistrez le brouillon avant de lancer le contr\u00F4le." }), modifiable && _jsx("div", { className: "ligne-actions", children: _jsx("button", { type: "button", className: "bouton secondaire", disabled: modifie || envoi, onClick: () => void controler(), children: "Lancer la simulation de contr\u00F4le" }) }), erreur && _jsx(Alerte, { children: erreur }), controle && (_jsxs(_Fragment, { children: [controle.bloquants.length > 0
                        ? _jsxs(Alerte, { children: [controle.bloquants.length, " anomalie", controle.bloquants.length > 1 ? 's' : '', " bloquent la publication :", _jsx("ul", { children: controle.bloquants.slice(0, 30).map((b) => _jsx("li", { children: b }, b)) })] })
                        : _jsxs(Alerte, { type: "succes", children: ["Aucune anomalie.", controle.ecartMaxPourcent !== null && controle.ecartMaxPourcent !== undefined && ` Écart maximal : ${String(controle.ecartMaxPourcent).replace('.', ',')} %.`] }), controle.comparaisons.length > 0 && (_jsx("div", { className: "tableau-cadre", children: _jsxs("table", { className: "tableau compact", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Cat\u00E9gorie" }), _jsx("th", { scope: "col", children: "V\u00E9hicule test" }), _jsx("th", { scope: "col", className: "droite", children: "Prime publi\u00E9e" }), _jsx("th", { scope: "col", className: "droite", children: "Nouvelle prime" }), _jsx("th", { scope: "col", className: "droite", children: "\u00C9cart" })] }) }), _jsx("tbody", { children: controle.comparaisons.map((c) => (_jsxs("tr", { children: [_jsx("td", { children: c.categorie }), _jsx("td", { children: c.vehicule }), _jsx("td", { className: "droite chiffres", children: montantFcfa(c.primeActuelle) }), _jsx("td", { className: "droite chiffres", children: montantFcfa(c.primeNouvelle) }), _jsx("td", { className: Math.abs(c.ecartPourcent ?? 0) > 10 ? 'droite chiffres ecart-fort' : 'droite chiffres', children: c.ecart === null || c.ecart === undefined ? '—' : `${c.ecart > 0 ? '+' : ''}${c.ecart.toLocaleString('fr-FR')} (${String(c.ecartPourcent).replace('.', ',')} %)` })] }, c.categorie + c.vehicule))) })] }) })), modifiable && controle.bloquants.length === 0 && (_jsxs(_Fragment, { children: [controle.confirmationRequise && (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: confirme, onChange: (e) => setConfirme(e.target.checked) }), _jsxs("span", { children: ["Je confirme un \u00E9cart de prime de ", String(controle.ecartMaxPourcent).replace('.', ','), " % par rapport \u00E0 la version publi\u00E9e."] })] })), _jsx("div", { className: "actions", children: _jsxs("button", { type: "button", className: "bouton principal", disabled: !publiable || envoi, onClick: () => void publier(), children: ["Publier la version n\u00B0 ", version.numero] }) })] }))] }))] }));
}
