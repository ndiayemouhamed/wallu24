import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { PiecesExigees } from '../parametres/ParametresSouscription';
/** Produits : offre de chaque compagnie sur une branche (BO-T2). */
export function ProduitsListe() {
    const { api } = useSession();
    const { donnees, chargement } = useChargement(async () => (await api.client.GET('/catalogue/produits')).data, 'produits');
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsx("h1", { className: "titre-page", children: "Offres des compagnies" }), _jsx("p", { className: "aide", children: "Un produit est l'offre d'une compagnie sur une branche. Pour en cr\u00E9er un, ouvrez la fiche de la compagnie." })] }) }), _jsxs("div", { className: "tableau-cadre", "aria-busy": chargement, children: [_jsxs("table", { className: "tableau", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Produit" }), _jsx("th", { scope: "col", children: "Compagnie" }), _jsx("th", { scope: "col", children: "Branche" }), _jsx("th", { scope: "col", className: "droite", children: "Cat\u00E9gories" }), _jsx("th", { scope: "col", className: "droite", children: "Garanties" }), _jsx("th", { scope: "col", children: "Statut" })] }) }), _jsx("tbody", { children: donnees?.map((p) => (_jsxs("tr", { children: [_jsx("td", { children: _jsx(Link, { to: `/produits/${p.code}`, className: "lien-ligne", children: p.libelle ?? p.code }) }), _jsx("td", { children: p.compagnieNom }), _jsx("td", { children: p.brancheLibelle }), _jsx("td", { className: "droite chiffres", children: p.nombreCategories }), _jsx("td", { className: "droite chiffres", children: p.nombreGaranties }), _jsx("td", { children: _jsx(BadgeStatut, { statut: p.actif ? 'ACTIF' : 'INACTIF' }) })] }, p.code))) })] }), donnees && donnees.length === 0 && _jsx("p", { className: "vide", children: "Aucun produit." })] })] }));
}
/** Ce qui manque pour activer le produit (mêmes règles que le serveur, qui reste juge). */
export function manquesProduit(p, categories, garanties) {
    const m = [];
    if (categories.length === 0)
        m.push('Proposer au moins une catégorie.');
    for (const g of p.garanties)
        if (g.obligatoire && !garanties.includes(g.code))
            m.push(`Accorder la garantie obligatoire ${g.libelle}.`);
    if (p.brancheType === 'AUTO') {
        for (const c of p.categories)
            if (categories.includes(c.categorie) && !c.bareme)
                m.push(`Aucun barème RC pour ${c.libelle} : importez-le d'abord.`);
    }
    return m;
}
export function ProduitFiche() {
    const { code } = useParams();
    const { api, etat } = useSession();
    const [produit, setProduit] = useState(null);
    const [introuvable, setIntrouvable] = useState(false);
    const [libelle, setLibelle] = useState('');
    const [description, setDescription] = useState('');
    const [actif, setActif] = useState(false);
    const [categories, setCategories] = useState([]);
    const [garanties, setGaranties] = useState([]);
    const [erreur, setErreur] = useState(null);
    const [succes, setSucces] = useState(null);
    const [envoi, setEnvoi] = useState(false);
    const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
    function remplir(p) {
        setProduit(p);
        setLibelle(p.libelle ?? '');
        setDescription(p.description ?? '');
        setActif(p.actif);
        setCategories(p.categories.filter((c) => c.proposee).map((c) => c.categorie));
        setGaranties(p.garanties.filter((g) => g.accordee).map((g) => g.code));
    }
    useEffect(() => {
        api.client.GET('/catalogue/produits/{code}', { params: { path: { code: code } } }).then(({ data }) => {
            if (data)
                remplir(data);
            else
                setIntrouvable(true);
        });
    }, [api, code]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Produit introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/produits", children: "Revenir \u00E0 la liste" }) })] });
    if (!produit)
        return _jsx("p", { className: "aide", "aria-busy": "true", children: "Chargement\u2026" });
    const basculer = (liste, valeur) => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);
    const manques = manquesProduit(produit, categories, garanties);
    async function enregistrer(ev) {
        ev.preventDefault();
        setErreur(null);
        setSucces(null);
        if (actif && manques.length) {
            setErreur({ texte: 'Le produit ne peut pas être activé :', details: manques });
            return;
        }
        setEnvoi(true);
        const { data, error } = await api.client.PUT('/catalogue/produits/{code}', {
            params: { path: { code: code } },
            body: { libelle: libelle.trim() || null, description: description.trim() || null, slogan: produit.slogan ?? null, actif, categories, garanties, version: produit.version },
        });
        setEnvoi(false);
        if (error) {
            const p = error;
            setErreur({ texte: p.code === 'PRODUIT_INCOMPLET' ? 'Le produit ne peut pas être activé :' : messageErreur(p), details: (p.erreurs ?? []).map((e) => e.message) });
            return;
        }
        remplir(data);
        setSucces('Produit enregistré.');
    }
    const p = { disabled: !modifiable || envoi };
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: `/compagnies/${produit.compagnie}`, className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), produit.compagnieNom] }), _jsx("div", { className: "entete-page", children: _jsxs("div", { children: [_jsxs("h1", { className: "titre-page", children: [produit.compagnieNom, " \u00B7 ", produit.brancheLibelle] }), _jsxs("p", { className: "aide", children: ["Code ", _jsx("span", { className: "code", children: produit.code }), " \u00B7 ", _jsx(BadgeStatut, { statut: produit.actif ? 'ACTIF' : 'INACTIF' })] })] }) }), _jsxs("form", { onSubmit: enregistrer, noValidate: true, className: "formulaire", children: [erreur && _jsxs(Alerte, { children: [erreur.texte, erreur.details.length > 0 && _jsx("ul", { children: erreur.details.map((d) => _jsx("li", { children: d }, d)) })] }), succes && _jsx(Alerte, { type: "succes", children: succes }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Pr\u00E9sentation" }), _jsxs("div", { className: "grille", children: [_jsx(Champ, { libelle: "Nom commercial", value: libelle, onChange: (e) => setLibelle(e.target.value), ...p }), _jsx(Champ, { libelle: "Description", large: true, value: description, onChange: (e) => setDescription(e.target.value), ...p })] })] }), _jsxs("fieldset", { className: "carte", children: [_jsx("legend", { className: "titre-carte", children: "Cat\u00E9gories propos\u00E9es" }), _jsx("div", { className: "cases", children: produit.categories.map((c) => (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: categories.includes(c.categorie), onChange: () => setCategories(basculer(categories, c.categorie)), ...p }), _jsxs("span", { children: [c.libelle, " ", _jsx("span", { className: "code", children: c.categorie }), produit.brancheType === 'AUTO' && !c.bareme && _jsx("span", { className: "aide", children: " \u00B7 sans bar\u00E8me RC" })] })] }, c.categorie))) })] }), _jsxs("fieldset", { className: "carte", children: [_jsx("legend", { className: "titre-carte", children: "Garanties accord\u00E9es" }), _jsx("div", { className: "cases", children: produit.garanties.map((g) => (_jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: garanties.includes(g.code), onChange: () => setGaranties(basculer(garanties, g.code)), ...p }), _jsxs("span", { children: [g.libelle, " ", _jsx("span", { className: "code", children: g.code }), g.obligatoire && _jsx("span", { className: "aide", children: " \u00B7 obligatoire" })] })] }, g.code))) })] }), _jsxs("section", { className: "carte", children: [_jsx("h2", { className: "titre-carte", children: "Statut" }), _jsxs("label", { className: "case", children: [_jsx("input", { type: "checkbox", checked: actif, onChange: (e) => setActif(e.target.checked), ...p }), _jsx("span", { children: "Produit actif : propos\u00E9 dans les simulations" })] }), actif && manques.length > 0 && _jsxs(Alerte, { children: ["Pour activer ce produit :", _jsx("ul", { children: manques.map((m) => _jsx("li", { children: m }, m)) })] })] }), modifiable && (_jsxs("div", { className: "actions", children: [_jsx(Link, { to: `/compagnies/${produit.compagnie}`, className: "bouton secondaire", children: "Annuler" }), _jsx("button", { type: "submit", className: "bouton principal", disabled: envoi, children: envoi ? 'Enregistrement…' : 'Enregistrer' })] }))] }), _jsx(PiecesExigees, { produit: produit.code })] }));
}
