import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { COLONNES_MODELE, fractionVersPourcent, lignesModele, lireModeleRc, pourcentVersFraction } from '../tarifs/modeleRc';
import { ecrirePlagesTexte, lirePlagesTexte } from '../tarifs/VersionTarif';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const ID = '22222222-2222-2222-2222-222222222222';
const PLAGE = { categorie: 'CAT1', energie: 'ESSENCE', remorque: false, de: 1, a: 50, montant: 100000 };
const VERSION = {
    id: ID, compagnie: 'AXA', numero: 2, statut: 'BROUILLON', commentaire: null, creePar: 'awa.ndiaye', creeLe: '2026-12-01T10:00:00Z',
    publiePar: null, publieLe: null, differences: null, rc: [PLAGE],
    regles: [{ categorie: 'CAT1', garantie: 'VOL', methode: 'POURCENT_VALEUR_DECLAREE', taux: '0.0021', minimum: 1680 }],
    frais: [{ ordre: 1, code: 'FGA', libelle: 'Fonds de garantie automobile', type: 'TAUX', tauxPourcent: '2.5', base: 'RC', montant: null }],
    rcMoto: [
        { engin: 'MOTO', de: 1, a: 125, montant: 26000 },
        { engin: 'MOTO', de: 126, a: null, montant: 40000 },
    ],
    controle: null, version: 4,
};
const CONTROLE = {
    effectueLe: '2026-12-01T10:05:00Z', bloquants: [], confirmationRequise: true, ecartMaxPourcent: 20,
    comparaisons: [{ categorie: 'CAT1', vehicule: 'Citadine essence 5 CV', primeActuelle: 100000, primeNouvelle: 120000, ecart: 20000, ecartPourcent: 20 }],
};
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME),
        'GET /catalogue/compagnies/AXA': () => json({ code: 'AXA', nom: 'Axa Senegal', actif: true, logo: null, nombreProduitsActifs: 1, version: 0 }), ...routes });
}
describe('Modèle Excel du barème RC', () => {
    it('lit les lignes valides et rapporte les lignes refusées avec leur numéro', () => {
        const { plages, refus } = lireModeleRc([
            [...COLONNES_MODELE],
            ['CAT1', 'Essence', 'NON', 1, 10, 45121],
            ['cat1', 'DIESEL/ELECT', 'oui', '11', '50', '52 000'],
            [null, null, null, null, null, null],
            ['CAT9', 'Kérosène', 'PEUT-ÊTRE', 20, 10, -5],
        ]);
        expect(plages).toEqual([
            { categorie: 'CAT1', energie: 'ESSENCE', remorque: false, de: 1, a: 10, montant: 45121 },
            { categorie: 'CAT1', energie: 'HYBRIDE_DIESEL', remorque: true, de: 11, a: 50, montant: 52000 },
        ]);
        expect(refus).toHaveLength(1);
        expect(refus[0].ligne).toBe(5);
        expect(refus[0].message).toContain('catégorie');
    });
    it('refuse un fichier qui ne suit pas le modèle', () => {
        expect(lireModeleRc([['Cat', 'Prime']]).refus[0].message).toContain('Téléchargez le modèle');
    });
    it('produit le modèle prérempli, relu à l’identique', () => {
        expect(lireModeleRc(lignesModele([PLAGE])).plages).toEqual([PLAGE]);
    });
    it('convertit taux et plages des règles', () => {
        expect(fractionVersPourcent('0.0021')).toBe('0,21');
        expect(pourcentVersFraction('0,21')).toBe('0.0021');
        expect(pourcentVersFraction('abc')).toBeNull();
        const p = lirePlagesTexte('1-10 : 15000 ; 11-15 : 25 000 ; 16- : 35000');
        expect(p).toEqual([{ de: 1, a: 10, montant: 15000 }, { de: 11, a: 15, montant: 25000 }, { de: 16, a: null, montant: 35000 }]);
        expect(ecrirePlagesTexte(p ?? undefined)).toBe('1-10 : 15000 ; 11-15 : 25000 ; 16- : 35000');
        expect(lirePlagesTexte('n’importe quoi')).toBeNull();
    });
});
describe('Version de tarif', () => {
    it('enregistre une prime modifiée avec la version du brouillon', async () => {
        const { fetchFn, appels } = connecte({
            [`GET /tarifs/versions/${ID}`]: () => json(VERSION),
            [`PUT /tarifs/versions/${ID}`]: (_r, corps) => json({ ...VERSION, ...corps, version: 5 }),
        });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        const prime = await screen.findByLabelText('Prime, plage 1');
        await userEvent.clear(prime);
        await userEvent.type(prime, '110000');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({
            rc: [{ ...PLAGE, montant: 110000 }], version: 4, frais: [{ code: 'FGA', ordre: 1 }]
        }));
        expect(await screen.findByText(/Brouillon enregistré/)).toBeInTheDocument();
    });
    it('barème moto : modifie une prime, ajoute une tranche triporteur et envoie le tout', async () => {
        const { fetchFn, appels } = connecte({
            [`GET /tarifs/versions/${ID}`]: () => json(VERSION),
            [`PUT /tarifs/versions/${ID}`]: (_r, corps) => json({ ...VERSION, ...corps, version: 5 }),
        });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Barème RC par cylindrée (cm³)' }));
        expect(screen.getByLabelText('À, tranche 2')).toHaveValue('');
        const prime = screen.getByLabelText('Prime, tranche 1');
        await userEvent.clear(prime);
        await userEvent.type(prime, '28000');
        await userEvent.click(screen.getByRole('button', { name: 'Tranche triporteur' }));
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({
            rcMoto: [
                { engin: 'MOTO', de: 1, a: 125, montant: 28000 },
                { engin: 'MOTO', de: 126, a: null, montant: 40000 },
                { engin: 'TRIPORTEUR', de: 1, a: null, montant: 1 },
            ],
        }));
    });
    it('demande de confirmer un écart de plus de 10 % avant de publier', async () => {
        const { fetchFn, appels } = connecte({
            [`GET /tarifs/versions/${ID}`]: () => json(VERSION),
            [`POST /tarifs/versions/${ID}/controle`]: () => json(CONTROLE),
            [`POST /tarifs/versions/${ID}/publication`]: () => json({ ...VERSION, statut: 'PUBLIEE', publieLe: '2026-12-01T10:06:00Z', controle: null,
                differences: { rc: 2, regles: 0, frais: 0, details: ['RC CAT1 ESSENCE 1–50 CV : 120000 FCFA'] } }),
        });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Contrôle et publication' }));
        await userEvent.click(screen.getByRole('button', { name: 'Lancer la simulation de contrôle' }));
        const publier = await screen.findByRole('button', { name: 'Publier la version n° 2' });
        expect(publier).toBeDisabled();
        await userEvent.click(screen.getByLabelText(/Je confirme un écart de prime de 20 %/));
        expect(publier).toBeEnabled();
        await userEvent.click(publier);
        await waitFor(() => expect(appels.find((a) => a.chemin.endsWith('/publication'))?.corps).toEqual({ confirmerEcart: true, version: 4 }));
        expect(await screen.findByText(/RC CAT1 ESSENCE 1–50 CV/)).toBeInTheDocument();
    });
    it('affiche les anomalies bloquantes sans proposer la publication', async () => {
        const { fetchFn } = connecte({
            [`GET /tarifs/versions/${ID}`]: () => json(VERSION),
            [`POST /tarifs/versions/${ID}/controle`]: () => json({ ...CONTROLE, bloquants: ['CAT1 · DIESEL : aucune prime de 11 à 15 CV.'], confirmationRequise: false }),
        });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Contrôle et publication' }));
        await userEvent.click(screen.getByRole('button', { name: 'Lancer la simulation de contrôle' }));
        expect(await screen.findByText(/aucune prime de 11 à 15 CV/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Publier/ })).toBeNull();
    });
});
