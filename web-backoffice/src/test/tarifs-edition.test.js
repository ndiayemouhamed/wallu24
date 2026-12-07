import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const ID = '22222222-2222-2222-2222-222222222222';
const ANCIENNE = '33333333-3333-3333-3333-333333333333';
const PLAGE = { categorie: 'CAT1', energie: 'ESSENCE', remorque: false, de: 1, a: 50, montant: 100000 };
const VERSION = {
    id: ID, compagnie: 'AXA', numero: 2, statut: 'BROUILLON', commentaire: null, creePar: 'awa.ndiaye', creeLe: '2026-12-01T10:00:00Z',
    publiePar: null, publieLe: null, differences: null, rc: [PLAGE],
    regles: [{ categorie: 'CAT1', garantie: 'VOL', methode: 'POURCENT_VALEUR_DECLAREE', taux: '0.0021', minimum: 1680 }],
    frais: [
        { ordre: 1, code: 'FGA', libelle: 'Fonds de garantie automobile', type: 'TAUX', tauxPourcent: '2.5', base: 'RC', montant: null },
        { ordre: 2, code: 'POLICE', libelle: 'Coût de police', type: 'MONTANT', tauxPourcent: null, base: null, montant: 15000 },
    ],
    rcMoto: [{ engin: 'MOTO', de: 1, a: null, montant: 26000 }],
    controle: null, version: 4,
};
const PROBLEME = (detail, erreurs) => json({ type: 'urn:x', title: 'x', status: 422, code: 'VALIDATION', detail, erreurs }, 422);
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({
        'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME),
        'GET /catalogue/compagnies/AXA': () => json({ code: 'AXA', nom: 'Axa Senegal', actif: true, logo: null, nombreProduitsActifs: 1, version: 0 }),
        ...routes,
    });
}
/** Enregistre le brouillon et rend le corps du PUT envoyé. */
async function enregistrer(appels) {
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
    await waitFor(() => expect(appels.some((a) => a.methode === 'PUT')).toBe(true));
    return appels.find((a) => a.methode === 'PUT').corps;
}
describe('Liste des tarifs', () => {
    it('réunit compagnies du catalogue et tarifs, triées par nom, avec le brouillon en cours', async () => {
        const { fetchFn } = connecte({
            'GET /tarifs/compagnies': () => json([{ compagnie: 'AXA', numeroPublie: 3, publieLe: '2026-11-02T09:00:00Z', brouillonId: ID }]),
            'GET /catalogue/compagnies': () => json([
                { code: 'SAAR', nom: 'Saar Assurances', actif: true, logo: null, nombreProduitsActifs: 0, version: 0 },
                { code: 'AXA', nom: 'Axa Senegal', actif: true, logo: null, nombreProduitsActifs: 1, version: 0 },
            ]),
        });
        rendreApp(fetchFn, '/tarifs');
        const lignes = await screen.findAllByRole('row');
        await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
        const [, axa, saar] = screen.getAllByRole('row');
        expect(lignes.length).toBeGreaterThan(0);
        expect(within(axa).getByRole('link', { name: 'Axa Senegal' })).toHaveAttribute('href', '/tarifs/AXA');
        expect(within(axa).getByText('n° 3')).toBeInTheDocument();
        expect(within(axa).getByRole('link', { name: 'En cours' })).toHaveAttribute('href', `/tarifs/versions/${ID}`);
        expect(within(saar).getByText('Aucune')).toBeInTheDocument();
    });
});
describe('Versions d’une compagnie', () => {
    const ARCHIVEE = { ...VERSION, id: ANCIENNE, numero: 1, statut: 'ARCHIVEE', commentaire: 'Barème 2025', publiePar: 'moussa.diop',
        publieLe: '2025-01-01T00:00:00Z', differences: { rc: 4, regles: 1, frais: 0, details: [] } };
    it('repart d’une version archivée et ouvre le nouveau brouillon', async () => {
        const { fetchFn, appels } = connecte({
            'GET /tarifs/compagnies/AXA/versions': () => json([ARCHIVEE]),
            'POST /tarifs/compagnies/AXA/versions': () => json({ ...VERSION, numero: 3 }, 201),
            [`GET /tarifs/versions/${ID}`]: () => json({ ...VERSION, numero: 3 }),
        });
        rendreApp(fetchFn, '/tarifs/AXA');
        expect(await screen.findByRole('heading', { name: 'Tarifs · Axa Senegal' })).toBeInTheDocument();
        expect(screen.getByText('RC 4 · règles 1 · frais 0')).toBeInTheDocument();
        expect(screen.getByText(/Barème 2025/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Repartir de cette version' }));
        expect(await screen.findByRole('heading', { name: /version n° 3/ })).toBeInTheDocument();
        expect(appels.find((a) => a.methode === 'POST' && a.chemin.endsWith('/versions'))?.corps).toEqual({ depuis: ANCIENNE, commentaire: null });
    });
    it('affiche le refus du serveur à l’ouverture d’une version', async () => {
        const { fetchFn } = connecte({
            'GET /tarifs/compagnies/AXA/versions': () => json([]),
            'POST /tarifs/compagnies/AXA/versions': () => PROBLEME('Un brouillon est déjà ouvert.'),
        });
        rendreApp(fetchFn, '/tarifs/AXA');
        expect(await screen.findByText(/Aucune version/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Nouvelle version' }));
        expect(await screen.findByText('Un brouillon est déjà ouvert.')).toBeInTheDocument();
    });
    it('propose de reprendre le brouillon existant plutôt que d’en ouvrir un autre', async () => {
        const { fetchFn } = connecte({ 'GET /tarifs/compagnies/AXA/versions': () => json([VERSION, ARCHIVEE]) });
        rendreApp(fetchFn, '/tarifs/AXA');
        expect(await screen.findByRole('link', { name: 'Reprendre le brouillon' })).toHaveAttribute('href', `/tarifs/versions/${ID}`);
        expect(screen.queryByRole('button', { name: 'Nouvelle version' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Repartir de cette version' })).toBeNull();
    });
});
describe('Édition d’un brouillon de tarif', () => {
    const routes = (put) => ({
        [`GET /tarifs/versions/${ID}`]: () => json(VERSION),
        [`PUT /tarifs/versions/${ID}`]: put ?? ((_r, corps) => json({ ...VERSION, ...corps, version: 5 })),
    });
    it('abandonne le brouillon et revient à la compagnie', async () => {
        const { fetchFn, appels } = connecte({
            ...routes(), [`DELETE /tarifs/versions/${ID}`]: () => new Response(null, { status: 204 }),
            'GET /tarifs/compagnies/AXA/versions': () => json([]),
        });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }));
        expect(await screen.findByRole('heading', { name: 'Tarifs · Axa Senegal' })).toBeInTheDocument();
        expect(appels.some((a) => a.methode === 'DELETE')).toBe(true);
    });
    it('traduit les erreurs de validation par ligne du barème', async () => {
        const { fetchFn } = connecte(routes(() => PROBLEME('Tarif invalide', [
            { champ: 'rc[0]', message: 'plages qui se chevauchent' },
            { champ: 'frais[1]', message: 'code déjà utilisé' },
            { champ: 'commentaire', message: 'trop long' },
        ])));
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.type(await screen.findByPlaceholderText(/hausse de la RC/), 'Essai');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }));
        expect(await screen.findByText('Barème RC par puissance, plage 1 : plages qui se chevauchent')).toBeInTheDocument();
        expect(screen.getByText('Taxes et frais, ligne 2 : code déjà utilisé')).toBeInTheDocument();
        expect(screen.getByText('commentaire : trop long')).toBeInTheDocument();
    });
    it('barème RC : ajoute, modifie puis supprime des plages', async () => {
        const { fetchFn, appels } = connecte(routes());
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Ajouter une plage' }));
        await userEvent.selectOptions(screen.getByLabelText('Catégorie, plage 2'), 'CAT2');
        await userEvent.selectOptions(screen.getByLabelText('Énergie, plage 2'), 'HYBRIDE_DIESEL');
        await userEvent.click(screen.getByLabelText('Remorque, plage 2'));
        await userEvent.clear(screen.getByLabelText('De, plage 2'));
        await userEvent.type(screen.getByLabelText('De, plage 2'), '5');
        await userEvent.clear(screen.getByLabelText('À, plage 2'));
        await userEvent.type(screen.getByLabelText('À, plage 2'), '9');
        await userEvent.clear(screen.getByLabelText('Prime, plage 2'));
        await userEvent.type(screen.getByLabelText('Prime, plage 2'), '75 000');
        await userEvent.click(screen.getByRole('button', { name: 'Supprimer la plage 1' }));
        expect((await enregistrer(appels)).rc).toEqual([
            { categorie: 'CAT2', energie: 'HYBRIDE_DIESEL', remorque: true, de: 5, a: 9, montant: 75000 },
        ]);
    });
    it('barème RC : refuse un fichier qui n’est pas un classeur Excel', async () => {
        const { fetchFn } = connecte(routes());
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        const champ = (await screen.findByText('Importer un fichier Excel')).querySelector('input');
        await userEvent.upload(champ, new File(['pas un classeur'], 'bareme.xlsx'));
        expect(await screen.findByText(/Fichier illisible/)).toBeInTheDocument();
        expect(screen.getByText(/Import refusé : 1 ligne à corriger/)).toBeInTheDocument();
    });
    it('barème moto : ajoute une tranche à la suite, la borne et la supprime', async () => {
        const { fetchFn, appels } = connecte(routes());
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Barème RC par cylindrée (cm³)' }));
        await userEvent.type(screen.getByLabelText('À, tranche 1'), '125');
        await userEvent.click(screen.getByRole('button', { name: 'Tranche moto, scooter' }));
        expect(screen.getByLabelText('De, tranche 2')).toHaveValue('126');
        await userEvent.clear(screen.getByLabelText('De, tranche 2'));
        await userEvent.type(screen.getByLabelText('De, tranche 2'), '130');
        await userEvent.selectOptions(screen.getByLabelText('Engin, tranche 2'), 'TRIPORTEUR');
        await userEvent.click(screen.getByRole('button', { name: 'Supprimer la tranche 1' }));
        expect((await enregistrer(appels)).rcMoto).toEqual([{ engin: 'TRIPORTEUR', de: 130, a: null, montant: 1 }]);
    });
    it('autres garanties : règle en pourcentage, capital plafonné, plages et montant fixe', async () => {
        const { fetchFn, appels } = connecte(routes());
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Autres garanties' }));
        const regle1 = screen.getAllByRole('row')[1];
        const taux = within(regle1).getByLabelText(/Taux/);
        expect(taux).toHaveValue('0,21');
        await userEvent.clear(taux);
        await userEvent.type(taux, '0,3');
        await userEvent.tab();
        await userEvent.type(within(regle1).getByLabelText('Maximum'), '50 000');
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter une règle' }));
        await userEvent.selectOptions(screen.getByLabelText('Catégorie, règle 2'), 'CAT3');
        await userEvent.clear(screen.getByLabelText('Garantie, règle 2'));
        await userEvent.type(screen.getByLabelText('Garantie, règle 2'), 'bdg');
        await userEvent.selectOptions(screen.getByLabelText('Méthode, règle 2'), 'PLAGES_PUISSANCE');
        await userEvent.type(screen.getByLabelText('Plages, règle 2'), '1-10 : 15000 ; 11- : 25000');
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter une règle' }));
        await userEvent.clear(screen.getByLabelText('Garantie, règle 3'));
        await userEvent.type(screen.getByLabelText('Garantie, règle 3'), 'IC');
        const ligne3 = screen.getByLabelText('Garantie, règle 3').closest('tr');
        await userEvent.type(within(ligne3).getByLabelText('Montant'), '5000');
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter une règle' }));
        await userEvent.selectOptions(screen.getByLabelText('Méthode, règle 4'), 'POURCENT_CAPITAL_PLAFONNE');
        const ligne4 = screen.getByLabelText('Méthode, règle 4').closest('tr');
        await userEvent.type(within(ligne4).getByLabelText('Plafond'), '1000000');
        await userEvent.click(screen.getByRole('button', { name: 'Supprimer la règle 4' }));
        expect((await enregistrer(appels)).regles).toEqual([
            { categorie: 'CAT1', garantie: 'VOL', methode: 'POURCENT_VALEUR_DECLAREE', taux: '0.003', minimum: 1680, maximum: 50000 },
            { categorie: 'CAT3', garantie: 'BDG', methode: 'PLAGES_PUISSANCE', plages: [{ de: 1, a: 10, montant: 15000 }, { de: 11, a: null, montant: 25000 }] },
            { categorie: 'CAT1', garantie: 'IC', methode: 'MONTANT_FIXE', montant: 5000 },
        ]);
    });
    it('taxes et frais : ajoute un taux, réordonne et supprime', async () => {
        const { fetchFn, appels } = connecte(routes());
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Taxes et frais' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter un frais' }));
        await userEvent.type(screen.getByLabelText('Code, frais 3'), 'tva');
        await userEvent.type(screen.getByLabelText('Libellé, frais 3'), 'Taxe');
        await userEvent.selectOptions(screen.getByLabelText('Type, frais 3'), 'TAUX');
        await userEvent.clear(screen.getByLabelText('Taux en %, frais 3'));
        await userEvent.type(screen.getByLabelText('Taux en %, frais 3'), '10,5');
        await userEvent.selectOptions(screen.getByLabelText('Base, frais 3'), 'GARANTIES');
        await userEvent.click(screen.getByRole('button', { name: 'Monter le frais 3' }));
        await userEvent.clear(screen.getByLabelText('Montant, frais 3'));
        await userEvent.type(screen.getByLabelText('Montant, frais 3'), '20 000');
        await userEvent.selectOptions(screen.getByLabelText('Type, frais 1'), 'MONTANT');
        await userEvent.click(screen.getByRole('button', { name: 'Descendre le frais 1' }));
        await userEvent.click(screen.getByRole('button', { name: 'Supprimer le frais 2' }));
        expect((await enregistrer(appels)).frais).toEqual([
            { ordre: 1, code: 'TVA', libelle: 'Taxe', type: 'TAUX', tauxPourcent: '10.5', base: 'GARANTIES', montant: null },
            { ordre: 2, code: 'POLICE', libelle: 'Coût de police', type: 'MONTANT', tauxPourcent: null, base: null, montant: 20000 },
        ]);
    });
});
describe('Version publiée (lecture seule)', () => {
    it('affiche barèmes, règles et frais sans champ de saisie', async () => {
        const publiee = {
            ...VERSION, statut: 'PUBLIEE', publieLe: '2026-11-02T09:00:00Z', publiePar: 'moussa.diop',
            regles: [
                ...VERSION.regles,
                { categorie: 'CAT2', garantie: 'BDG', methode: 'PLAGES_PUISSANCE', plages: [{ de: 1, a: null, montant: 9000 }] },
                { categorie: 'CAT2', garantie: 'INC', methode: 'POURCENT_CAPITAL_PLAFONNE', taux: '0.01', plafond: 2000000, partValeurDeclaree: '0.5' },
            ],
        };
        const { fetchFn } = connecte({ [`GET /tarifs/versions/${ID}`]: () => json(publiee) });
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        expect(await screen.findByText(/par moussa.diop/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Enregistrer le brouillon' })).toBeNull();
        expect(screen.getByText('Essence')).toBeInTheDocument();
        expect(screen.queryAllByRole('textbox')).toHaveLength(0);
        await userEvent.click(screen.getByRole('tab', { name: 'Barème RC par cylindrée (cm³)' }));
        expect(screen.getByText('sans limite')).toBeInTheDocument();
        expect(screen.getByText('Moto, scooter')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('tab', { name: 'Autres garanties' }));
        expect(screen.getByText('1- : 9000')).toBeInTheDocument();
        expect(screen.getByText('50 %')).toBeInTheDocument();
        expect(screen.getByText('Montant selon la puissance')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('tab', { name: 'Taxes et frais' }));
        expect(screen.getByText('FGA')).toBeInTheDocument();
        expect(screen.getByText('Montant fixe')).toBeInTheDocument();
    });
    it('signale une version introuvable', async () => {
        const { fetchFn } = connecte({});
        rendreApp(fetchFn, `/tarifs/versions/${ID}`);
        expect(await screen.findByRole('heading', { name: 'Version introuvable' })).toBeInTheDocument();
    });
});
