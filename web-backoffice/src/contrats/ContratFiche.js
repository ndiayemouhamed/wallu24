import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Carte, Definitions } from '../commun/composants';
import { horodatage, jour } from '../sinistres/outils';
import { BadgeContrat } from './ContratsListe';
import { fcfa, MOYENS, nomAssure, telecharger } from './outils';
import { Annulation, ouvrePieces, Paiements, Pieces } from './SuiviContrat';
const ENERGIES = {
    ESSENCE: 'Essence', DIESEL: 'Diesel', HYBRIDE_ESSENCE: 'Hybride essence', HYBRIDE_DIESEL: 'Hybride diesel', ELECTRIQUE: 'Électrique',
};
const USAGES = { PERSONNEL: 'Personnel', PROFESSIONNEL: 'Professionnel' };
const ENGINS = { MOTO: 'Moto', TRIPORTEUR: 'Triporteur' };
const LIGNES = { NON_ACCORDEE: 'Non accordée', NON_DISPONIBLE: 'Non proposée' };
/** Fiche d'un contrat : assuré, véhicule, garanties, montants, paiement et documents. */
export function ContratFiche() {
    const { id } = useParams();
    const { api, etat } = useSession();
    const moi = etat.statut === 'connecte' ? etat.moi : null;
    const [contrat, setContrat] = useState(null);
    const [introuvable, setIntrouvable] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [message, setMessage] = useState(null);
    const [version, setVersion] = useState(0);
    const [categories, setCategories] = useState({});
    useEffect(() => {
        api.client.GET('/simulations/auto/categories').then(({ data }) => {
            if (data)
                setCategories(Object.fromEntries(data.map((k) => [k.numero, k.titre])));
        }).catch(() => undefined);
    }, [api]);
    useEffect(() => {
        api.client.GET('/contrats/{id}', { params: { path: { id: id } } }).then(({ data }) => {
            if (data)
                setContrat(data);
            else
                setIntrouvable(true);
        });
    }, [api, id, version]);
    if (introuvable)
        return _jsxs(_Fragment, { children: [_jsx("h1", { className: "titre-page", children: "Contrat introuvable" }), _jsx("p", { className: "aide", children: _jsx(Link, { to: "/contrats", children: "Revenir \u00E0 la liste" }) })] });
    if (!contrat || !moi)
        return _jsx("p", { className: "aide", "aria-busy": "true", children: "Chargement\u2026" });
    const c = contrat;
    const v = c.vehicule;
    const moto = v.categorie === 5 && v.cylindreeCm3 != null;
    const recharger = (texte) => { setMessage(texte); setVersion((n) => n + 1); };
    const annulable = (c.statut === 'ACTIF' || c.statut === 'EN_ATTENTE_PAIEMENT') && peut(moi, '39m');
    async function document(type) {
        setErreur(null);
        const chemin = type === 'attestation' ? '/contrats/{id}/attestation' : '/contrats/{id}/note-operation';
        const { data } = await api.client.GET(chemin, { params: { path: { id: c.id } }, parseAs: 'blob' });
        if (!data) {
            setErreur("Le document n'a pas pu être téléchargé.");
            return;
        }
        telecharger(data, `${type}-${c.numero}.pdf`);
    }
    return (_jsxs(_Fragment, { children: [_jsxs(Link, { to: "/contrats", className: "retour", children: [_jsx(Icone, { nom: "retour", taille: 18 }), "Contrats"] }), _jsxs("div", { className: "entete-page", children: [_jsxs("div", { children: [_jsxs("h1", { className: "titre-page titre-sinistre", children: [_jsx("span", { className: "code", children: c.numero }), _jsx(BadgeContrat, { statut: c.statut })] }), _jsxs("p", { className: "aide", children: ["Souscrit le ", horodatage(c.creeLe), " \u00B7 du ", jour(c.dateDebut), " au ", jour(c.dateFin)] })] }), c.attestationDisponible && (_jsxs("div", { className: "actions-entete", children: [_jsx("button", { type: "button", className: "bouton secondaire", onClick: () => document('note-operation'), children: "Note d'op\u00E9ration" }), _jsx("button", { type: "button", className: "bouton principal", onClick: () => document('attestation'), children: "Attestation" })] }))] }), erreur && _jsx(Alerte, { children: erreur }), message && _jsx(Alerte, { type: "succes", children: message }), c.archiveLe && _jsxs(Alerte, { children: ["Contrat archiv\u00E9 : le client a supprim\u00E9 son compte le ", horodatage(c.archiveLe), "."] }), c.annulation && _jsxs(Alerte, { children: ["Contrat annul\u00E9 le ", horodatage(c.annulation.le), " : ", c.annulation.motif] }), !c.attestationDisponible && c.statut !== 'ANNULE' && _jsx("p", { className: "aide", children: "L'attestation et la note d'op\u00E9ration seront disponibles une fois le contrat pay\u00E9." }), _jsxs("div", { className: "colonnes", children: [_jsxs("div", { className: "colonne", children: [_jsx(Carte, { titre: "Assur\u00E9", children: _jsx(Definitions, { lignes: [['Nom', nomAssure(c)], ['Téléphone', _jsx("a", { href: `tel:${c.assure.telephone}`, children: c.assure.telephone })]] }) }), _jsx(Carte, { titre: "V\u00E9hicule", children: _jsx(Definitions, { lignes: [
                                        ['Immatriculation', _jsx("span", { className: "code", children: v.immatriculation })],
                                        ...(v.marque ? [['Marque', v.marque]] : []),
                                        ['Catégorie', categories[v.categorie] ? `${categories[v.categorie]} (cat. ${v.categorie})` : `Catégorie ${v.categorie}`],
                                        ...(v.usage ? [['Usage', USAGES[v.usage] ?? v.usage]] : []),
                                        ...(moto
                                            ? [['Engin', ENGINS[v.engin ?? 'MOTO'] ?? v.engin], ['Cylindrée', `${v.cylindreeCm3} cm³`]]
                                            : [['Énergie', ENERGIES[v.energie] ?? v.energie], ['Puissance', `${v.puissanceFiscaleCv} CV`]]),
                                        ['Places', String(v.nombrePlaces)], ['Année', String(v.annee)],
                                        ['Valeur à neuf', fcfa(v.valeurNeuve)], ['Valeur déclarée', fcfa(v.valeurDeclaree)],
                                    ] }) }), _jsx(Carte, { titre: "Garanties", children: _jsx(Definitions, { lignes: c.lignes.map((l) => [l.garantie.libelle, l.statut === 'ACCORDEE' && l.montant != null ? fcfa(l.montant) : (LIGNES[l.statut] ?? l.statut)]) }) })] }), _jsxs("div", { className: "colonne", children: [_jsx(Carte, { titre: "Montants", children: _jsxs("dl", { className: "montants", children: [_jsxs("div", { children: [_jsxs("dt", { children: ["Prime TTC (", c.compagnie.nom, ")"] }), _jsx("dd", { children: fcfa(c.primeTtc) })] }), _jsxs("div", { children: [_jsx("dt", { children: "Frais d'op\u00E9ration" }), _jsx("dd", { children: fcfa(c.fraisOperation) })] }), _jsxs("div", { className: "total", children: [_jsx("dt", { children: "Total pay\u00E9" }), _jsx("dd", { children: fcfa(c.totalPaye) })] })] }) }), _jsx(Carte, { titre: "Vente et paiement", children: _jsx(Definitions, { lignes: [
                                        ['Compagnie', c.compagnie.nom],
                                        ['Vendu par', c.reseau ? `${c.reseau.nom} (${c.reseau.code})` : 'Application mobile'],
                                        ['Moyen de paiement', c.paiement ? MOYENS[c.paiement.moyen] : 'Pas encore payé'],
                                        ...(c.paiement ? [['Payé le', horodatage(c.paiement.payeLe)]] : []),
                                    ] }) })] })] }), _jsx(Pieces, { contratId: c.id, ouvrir: ouvrePieces(moi) }), _jsx(Paiements, { contratId: c.id, version: version, peutDeclarer: peut(moi, '39m'), contratAnnule: c.statut === 'ANNULE', surDeclare: () => recharger('Remboursement déclaré.') }), annulable && _jsx(Annulation, { contrat: c, surAnnule: () => recharger('Contrat annulé.') })] }));
}
