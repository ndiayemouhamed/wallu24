import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { manquesProduit } from '../catalogue/Produits';
import { verifierCompagnie } from '../catalogue/CompagnieFiche';
import { menuPour } from '../cadre/menu';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const AXA = { code: 'AXA', nom: 'Axa Senegal', adresse: null, contactNom: null, telephone: '+2214000000', email: null, registreCommerce: null,
    actif: true, logo: null, nombreProduitsActifs: 1, version: 3 };
const NSIA = { ...AXA, code: 'NSIA', nom: 'NSIA Senegal', actif: false, nombreProduitsActifs: 0 };
const PRODUIT = {
    code: 'AXA-AUTO', compagnie: 'AXA', compagnieNom: 'Axa Senegal', brancheId: 1, brancheType: 'AUTO', brancheLibelle: 'Automobile',
    libelle: null, description: null, slogan: null, actif: false, version: 2,
    categories: [
        { categorie: 'CAT1', libelle: 'Promenade et affaires', proposee: true, bareme: true },
        { categorie: 'CAT3', libelle: 'Transport public', proposee: false, bareme: false },
    ],
    garanties: [
        { code: 'RC', libelle: 'Responsabilité civile', obligatoire: true, accordee: false },
        { code: 'VOL', libelle: 'Vol', obligatoire: false, accordee: true },
    ],
};
const GESTIONNAIRE = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: '11111111-1111-1111-1111-111111111111', permissions: ['48ac', '38mca', '38ms'] };
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
describe('Règles du catalogue', () => {
    it('contrôle la fiche compagnie', () => {
        expect(verifierCompagnie({ code: 'axa', nom: '', adresse: '', contactNom: '', telephone: '12', email: 'x', registreCommerce: '' }, true))
            .toMatchObject({ code: expect.any(String), nom: 'Obligatoire.', telephone: expect.any(String), email: expect.any(String) });
        expect(verifierCompagnie({ code: '', nom: 'Sonam', adresse: '', contactNom: '', telephone: '', email: '', registreCommerce: '' }, false)).toEqual({});
    });
    it("liste ce qui manque pour activer un produit", () => {
        expect(manquesProduit(PRODUIT, [], ['VOL'])).toEqual([
            'Proposer au moins une catégorie.', 'Accorder la garantie obligatoire Responsabilité civile.'
        ]);
        expect(manquesProduit(PRODUIT, ['CAT1', 'CAT3'], ['RC'])).toEqual(['Aucun barème RC pour Transport public : importez-le d\'abord.']);
        expect(manquesProduit(PRODUIT, ['CAT1'], ['RC'])).toEqual([]);
    });
    it('ouvre le catalogue aux comptes qui en ont les droits', () => {
        const ids = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.filter((e) => e.route).map((e) => e.id)));
        expect(ids(GESTIONNAIRE)).toEqual(expect.arrayContaining(['cie', 'generique', 'produits']));
        expect(ids({ ...MOI_PLATEFORME, profils: ['VENDEUR'], permissions: [], operateurId: GESTIONNAIRE.operateurId })).not.toContain('cie');
    });
});
describe('Compagnies', () => {
    it('liste et filtre les compagnies', async () => {
        const { fetchFn } = connecte({ 'GET /catalogue/compagnies': () => json([AXA, NSIA]) }, GESTIONNAIRE);
        rendreApp(fetchFn, '/compagnies');
        expect(await screen.findByRole('link', { name: /Axa Senegal/ })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Inactives' }));
        expect(screen.queryByRole('link', { name: /Axa Senegal/ })).toBeNull();
        expect(screen.getByRole('link', { name: /NSIA Senegal/ })).toBeInTheDocument();
    });
    it('crée une compagnie puis ouvre sa fiche', async () => {
        const { fetchFn, appels } = connecte({
            'POST /catalogue/compagnies': (_r, corps) => json({ ...AXA, ...corps, code: 'SONAM', version: 0 }, 201),
            'GET /catalogue/compagnies/SONAM': () => json({ ...AXA, code: 'SONAM', nom: 'Sonam' }),
            'GET /catalogue/produits': () => json([]),
            'GET /catalogue/branches': () => json([]),
        }, GESTIONNAIRE);
        rendreApp(fetchFn, '/compagnies/nouvelle');
        await userEvent.type(await screen.findByLabelText(/^Code/), 'sonam');
        await userEvent.type(screen.getByLabelText(/^Nom/), 'Sonam');
        await userEvent.type(screen.getByLabelText(/Téléphone du service client/), '33 889 00 00');
        await userEvent.click(screen.getByRole('button', { name: 'Créer la compagnie' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/catalogue/compagnies')?.corps).toMatchObject({ code: 'SONAM', nom: 'Sonam', telephone: '+221338890000', email: null }));
        expect(await screen.findByText(/Compagnie créée/)).toBeInTheDocument();
    });
    it('désactive une compagnie avec sa version', async () => {
        const { fetchFn, appels } = connecte({
            'GET /catalogue/compagnies/AXA': () => json(AXA),
            'PUT /catalogue/compagnies/AXA': (_r, corps) => json({ ...AXA, ...corps, version: 4 }),
            'GET /catalogue/produits': () => json([]),
            'GET /catalogue/branches': () => json([]),
        }, GESTIONNAIRE);
        rendreApp(fetchFn, '/compagnies/AXA');
        await userEvent.selectOptions(await screen.findByLabelText('Statut'), 'INACTIF');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({ actif: false, version: 3 }));
        expect(await screen.findByText(/n'apparaît plus dans les simulations/)).toBeInTheDocument();
    });
});
describe('Produits', () => {
    it("n'envoie pas un produit incomplet et affiche ce qui manque", async () => {
        const { fetchFn, appels } = connecte({ 'GET /catalogue/produits/AXA-AUTO': () => json(PRODUIT) }, GESTIONNAIRE);
        rendreApp(fetchFn, '/produits/AXA-AUTO');
        await userEvent.click(await screen.findByLabelText(/Produit actif/));
        expect(screen.getByText(/Accorder la garantie obligatoire/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        expect(appels.some((a) => a.methode === 'PUT')).toBe(false);
    });
    it('enregistre les catégories et garanties cochées', async () => {
        const { fetchFn, appels } = connecte({
            'GET /catalogue/produits/AXA-AUTO': () => json(PRODUIT),
            'PUT /catalogue/produits/AXA-AUTO': () => json({ ...PRODUIT, actif: true, version: 3 }),
        }, GESTIONNAIRE);
        rendreApp(fetchFn, '/produits/AXA-AUTO');
        await userEvent.click(await screen.findByLabelText(/Responsabilité civile/));
        await userEvent.click(screen.getByLabelText(/Produit actif/));
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({
            actif: true, categories: ['CAT1'], garanties: ['VOL', 'RC'], version: 2
        }));
        expect(await screen.findByText('Produit enregistré.')).toBeInTheDocument();
    });
});
describe('Catalogue générique', () => {
    it('modifie le libellé d’une garantie', async () => {
        const branches = [{ id: 1, code: 100, type: 'AUTO', libelle: 'Automobile', description: null, slogan: null, actif: true, version: 0,
                sousBranches: [], garanties: [{ code: 'VOL', libelle: 'Vol', description: null, obligatoire: false, actif: true, version: 5 }] }];
        const { fetchFn, appels } = connecte({
            'GET /catalogue/branches': () => json(branches),
            'PUT /catalogue/garanties/VOL': () => new Response(null, { status: 204 }),
        }, GESTIONNAIRE);
        rendreApp(fetchFn, '/catalogue');
        await userEvent.click(await screen.findByRole('button', { name: 'Modifier garantie Vol' }));
        const champ = screen.getByLabelText('Libellé');
        await userEvent.clear(champ);
        await userEvent.type(champ, 'Vol du véhicule');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({ libelle: 'Vol du véhicule', description: null, actif: true, version: 5 }));
    });
    it('modifie le titre et le sous-titre d’une catégorie dans l’application', async () => {
        const branches = [{ id: 1, code: 100, type: 'AUTO', libelle: 'Automobile', description: null, slogan: null, actif: true, version: 0,
                sousBranches: [{ id: 1, code: 110, categorie: 'CAT1', libelle: 'Véhicules particuliers et de Tourisme', description: null,
                        slogan: null, actif: true, version: 2, titreApplication: 'Automobile', sousTitreApplication: 'Particulier, tourisme, professionnel' }],
                garanties: [] }];
        const { fetchFn, appels } = connecte({
            'GET /catalogue/branches': () => json(branches),
            'PUT /catalogue/sous-branches/1': () => new Response(null, { status: 204 }),
        }, GESTIONNAIRE);
        rendreApp(fetchFn, '/catalogue');
        expect(await screen.findByText(/Application : Automobile — Particulier, tourisme, professionnel/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Modifier catégorie/ }));
        const titre = screen.getByLabelText("Titre dans l'application");
        await userEvent.clear(titre);
        await userEvent.type(titre, 'Auto');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({
            libelle: 'Véhicules particuliers et de Tourisme', description: null, slogan: null, actif: true, version: 2,
            titreApplication: 'Auto', sousTitreApplication: 'Particulier, tourisme, professionnel'
        }));
    });
});
