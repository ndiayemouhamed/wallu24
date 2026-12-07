import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lireTaux, verifierReseau } from '../organisation/ReseauFiche';
import { verifierOperateur } from '../organisation/OperateurFiche';
import { versE164 } from '../commun/saisie';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const OP = {
    id: '11111111-1111-1111-1111-111111111111', code: 'SN-TERANGA-0001', statut: 'ACTIF', logo: null, nom: 'Teranga Distribution',
    adresse: 'Avenue Lamine Guèye', ville: 'Dakar', pays: 'SN', telephone: '+221338000000', email: 'contact@teranga.sn',
    contactNom: 'Diop', contactPrenom: 'Moussa', contactTelephone: '+221770000000', contactEmail: 'm.diop@teranga.sn',
    ninea: '0012345', registreCommerce: 'SN-DKR-2024-B-1', siteWeb: null, version: 0, creeLe: '2026-03-12T10:00:00Z', modifieLe: '2026-03-12T10:00:00Z',
};
const page = (contenu) => ({ page: 0, taille: 20, totalElements: contenu.length, totalPages: 1, contenu });
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
describe('Contrôles de saisie', () => {
    it('convertit les numéros en E.164', () => {
        expect(versE164('77 412 08 15')).toBe('+221774120815');
        expect(versE164('+221 33 951 20 14')).toBe('+221339512014');
        expect(versE164('00225 07 00 00 00 00')).toBe('+2250700000000');
    });
    it('lit un taux en pourcentage', () => {
        expect(lireTaux('12,5')).toBe(12.5);
        expect(lireTaux('100')).toBe(100);
        expect(lireTaux('100,01')).toBeNull();
        expect(lireTaux('1,234')).toBeNull();
    });
    it('signale les champs obligatoires et mal formés', () => {
        const e = verifierOperateur({ ...OP, nom: '', email: 'pas-un-email', telephone: '12', siteWeb: 'exemple' });
        expect(e).toMatchObject({ nom: 'Obligatoire.', email: expect.any(String), telephone: expect.any(String), siteWeb: expect.any(String) });
        expect(verifierReseau({ operateurId: '', code: 'mauvais code', nom: 'R', adresse: 'a', ville: 'v', pays: 'SN', telephone: '771234567',
            email: 'r@x.sn', siteWeb: '', ninea: '', registreCommerce: '', tauxRemuneration: '12' }, true)).toMatchObject({ operateurId: 'Obligatoire.', code: expect.any(String) });
    });
});
describe('Opérateurs', () => {
    it('liste, filtre par statut et recherche', async () => {
        const { fetchFn, appels } = connecte({ 'GET /operateurs': () => json(page([OP])) });
        rendreApp(fetchFn, '/operateurs');
        expect(await screen.findByRole('link', { name: /Teranga Distribution/ })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Actifs' }));
        await waitFor(() => expect(appels.at(-1)?.query.get('statut')).toBe('ACTIF'));
        await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher un opérateur' }), 'ter');
        await waitFor(() => expect(appels.at(-1)?.query.get('q')).toBe('ter'), { timeout: 2000 });
    });
    it("ne propose la création qu'à la plateforme", async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: OP.id };
        const { fetchFn } = connecte({ 'GET /operateurs': () => json(page([OP])) }, moi);
        rendreApp(fetchFn, '/operateurs');
        await screen.findByRole('link', { name: /Teranga Distribution/ });
        expect(screen.queryByRole('link', { name: /Nouvel opérateur/ })).toBeNull();
    });
    it('crée un opérateur avec des numéros en E.164 et un site web absent', async () => {
        const { fetchFn, appels } = connecte({
            'GET /operateurs': () => json(page([])),
            'POST /operateurs': () => json({ ...OP, id: '22222222-2222-2222-2222-222222222222' }, 201),
            'GET /operateurs/:id': () => json(OP),
            'GET /operateurs/:id/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
        });
        rendreApp(fetchFn, '/operateurs/nouveau');
        const saisir = async (libelle, valeur, n = 0) => userEvent.type(screen.getAllByLabelText(new RegExp(`^${libelle}`))[n], valeur);
        await screen.findByRole('heading', { name: 'Nouvel opérateur' });
        await saisir('Nom', 'Teranga Distribution');
        await saisir('Adresse', 'Avenue Lamine Guèye');
        await saisir('Ville', 'Dakar');
        await saisir('Téléphone', '33 800 00 00');
        await saisir('E-mail', 'contact@teranga.sn');
        await saisir('Prénom', 'Moussa');
        await saisir('Nom', 'Diop', 1);
        await saisir('Téléphone', '77 000 00 00', 1);
        await saisir('E-mail', 'm.diop@teranga.sn', 1);
        await saisir('NINEA', '0012345');
        await saisir('Registre du commerce', 'SN-DKR-2024-B-1');
        await userEvent.click(screen.getByRole('button', { name: "Créer l'opérateur" }));
        expect(await screen.findByText(/Opérateur créé/)).toBeInTheDocument();
        const corps = appels.find((a) => a.methode === 'POST' && a.chemin === '/operateurs')?.corps;
        expect(corps).toMatchObject({ telephone: '+221338000000', contactTelephone: '+221770000000', pays: 'SN', siteWeb: null });
    });
    it("place l'erreur d'unicité du serveur sous le bon champ", async () => {
        const { fetchFn } = connecte({
            'GET /operateurs/:id': () => json(OP),
            'GET /operateurs/:id/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
            'PUT /operateurs/:id': () => json({ type: 'urn:x', title: 'x', status: 409, code: 'VALEUR_DEJA_UTILISEE', erreurs: [{ champ: 'email', message: 'Cette adresse est déjà utilisée par un autre opérateur.' }] }, 409),
        });
        rendreApp(fetchFn, `/operateurs/${OP.id}`);
        await screen.findByRole('heading', { name: 'Teranga Distribution' });
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        expect(await screen.findByText('Cette adresse est déjà utilisée par un autre opérateur.')).toBeInTheDocument();
        expect(screen.getAllByLabelText(/^E-mail/)[0]).toHaveAttribute('aria-invalid', 'true');
    });
    it('refuse un logo de plus de 1 Mo sans appeler le serveur', async () => {
        const { fetchFn, appels } = connecte({
            'GET /operateurs/:id': () => json(OP),
            'GET /operateurs/:id/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
        });
        rendreApp(fetchFn, `/operateurs/${OP.id}`);
        const zone = await screen.findByRole('region', { name: 'Logo' });
        const gros = new File([new Uint8Array(1024 * 1024 + 1)], 'logo.png', { type: 'image/png' });
        fireEvent.change(within(zone).getByLabelText(/Déposer un logo/), { target: { files: [gros] } });
        expect(await within(zone).findByRole('alert')).toHaveTextContent('1 Mo maximum');
        expect(appels.some((a) => a.methode === 'PUT')).toBe(false);
    });
});
describe('Réseaux', () => {
    it('crée un réseau avec un code en majuscules et un taux décimal', async () => {
        const { fetchFn, appels } = connecte({
            'GET /operateurs': () => json(page([OP])),
            'POST /reseaux': () => json({ id: '33333333-3333-3333-3333-333333333333' }, 201),
            'GET /reseaux/:id': () => json({ id: '33333333-3333-3333-3333-333333333333', operateurId: OP.id, code: 'TERANGA-PIKINE', statut: 'ACTIF', logo: null,
                nom: 'Agences de Pikine', adresse: 'Route de Rufisque', ville: 'Pikine', pays: 'SN', telephone: '+221338000001', email: 'pikine@teranga.sn',
                siteWeb: null, ninea: null, registreCommerce: null, tauxRemuneration: 12.5, version: 0, creeLe: OP.creeLe, modifieLe: OP.modifieLe }),
            'GET /reseaux/:id/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
        });
        rendreApp(fetchFn, '/reseaux/nouveau');
        await screen.findByRole('heading', { name: 'Nouveau réseau' });
        await screen.findByRole('option', { name: 'Teranga Distribution' });
        await userEvent.selectOptions(screen.getByLabelText(/^Opérateur/), OP.id);
        await userEvent.type(screen.getByLabelText(/^Code/), 'teranga-pikine');
        await userEvent.type(screen.getByLabelText(/^Rémunération/), '12,5');
        await userEvent.type(screen.getByLabelText(/^Nom/), 'Agences de Pikine');
        await userEvent.type(screen.getByLabelText(/^Adresse du siège/), 'Route de Rufisque');
        await userEvent.type(screen.getByLabelText(/^Ville/), 'Pikine');
        await userEvent.type(screen.getByLabelText(/^Téléphone/), '33 800 00 01');
        await userEvent.type(screen.getByLabelText(/^E-mail/), 'pikine@teranga.sn');
        await userEvent.click(screen.getByRole('button', { name: 'Créer le réseau' }));
        expect(await screen.findByText(/Réseau créé/)).toBeInTheDocument();
        const corps = appels.find((a) => a.methode === 'POST' && a.chemin === '/reseaux')?.corps;
        expect(corps).toMatchObject({ operateurId: OP.id, code: 'TERANGA-PIKINE', tauxRemuneration: 12.5, ninea: null, telephone: '+221338000001' });
    });
});
describe('Pays', () => {
    const PAYS = [
        { code: 'SN', libelle: 'Sénégal', actif: true },
        { code: 'CI', libelle: "Côte d'Ivoire", actif: false },
        { code: 'ML', libelle: 'Mali', actif: true },
    ];
    it('liste les pays et active un pays', async () => {
        const { fetchFn, appels } = connecte({
            'GET /pays': () => json(PAYS),
            'PUT /pays/:code': (_r, corps) => json({ ...PAYS[1], ...corps }),
        });
        rendreApp(fetchFn, '/pays');
        expect(await screen.findByText("Côte d'Ivoire")).toBeInTheDocument();
        expect(screen.getByText(/2 actifs sur 3/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('checkbox', { name: "Proposer Côte d'Ivoire" }));
        await waitFor(() => expect(screen.getByRole('checkbox', { name: "Proposer Côte d'Ivoire" })).toBeChecked());
        expect(appels.find((a) => a.methode === 'PUT')).toMatchObject({ chemin: '/pays/CI', corps: { actif: true } });
    });
    it("ne laisse pas un compte d'opérateur changer les pays", async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: OP.id };
        const { fetchFn } = connecte({ 'GET /pays': () => json(PAYS) }, moi);
        rendreApp(fetchFn, '/pays');
        await screen.findByText('Mali');
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
    it("ne propose que les pays actifs à la création d'un opérateur, Sénégal par défaut", async () => {
        const { fetchFn } = connecte({ 'GET /pays': () => json(PAYS) });
        rendreApp(fetchFn, '/operateurs/nouveau');
        await screen.findByRole('option', { name: 'Mali' });
        const liste = screen.getByLabelText(/^Pays/);
        expect(within(liste).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sénégal', 'Mali']);
        expect(liste).toHaveValue('SN');
    });
});
const RESEAU = {
    id: '33333333-3333-3333-3333-333333333333', operateurId: OP.id, code: 'TERANGA-PIKINE', statut: 'ACTIF', logo: null,
    nom: 'Agences de Pikine', adresse: 'Route de Rufisque', ville: 'Pikine', pays: 'SN', telephone: '+221338000001', email: 'pikine@teranga.sn',
    siteWeb: null, ninea: null, registreCommerce: null, tauxRemuneration: 12.5, version: 0, creeLe: OP.creeLe, modifieLe: OP.modifieLe,
};
describe('Liste des réseaux', () => {
    it('affiche opérateur et rémunération, et filtre par opérateur puis par statut', async () => {
        const { fetchFn, appels } = connecte({
            'GET /operateurs': () => json(page([OP])),
            'GET /reseaux': (r) => json(page(new URL(r.url).searchParams.get('statut') === 'INACTIF' ? [] : [RESEAU])),
        });
        rendreApp(fetchFn, '/reseaux');
        const ligne = (await screen.findByText('Agences de Pikine')).closest('tr');
        expect(within(ligne).getByText('TERANGA-PIKINE')).toBeInTheDocument();
        expect(within(ligne).getByText('12,50 %')).toBeInTheDocument();
        await waitFor(() => expect(within(ligne).getByText('Teranga Distribution')).toBeInTheDocument());
        expect(screen.getByRole('link', { name: /Nouveau réseau/ })).toBeInTheDocument();
        await userEvent.selectOptions(screen.getByLabelText('Opérateur'), OP.id);
        await waitFor(() => expect(appels.at(-1)?.query.get('operateurId')).toBe(OP.id));
        await userEvent.selectOptions(screen.getByLabelText('Statut'), 'INACTIF');
        expect(await screen.findByText('Aucun réseau ne correspond à cette recherche.')).toBeInTheDocument();
        expect(appels.at(-1)?.query.get('statut')).toBe('INACTIF');
    });
    it("ne propose ni filtre d'opérateur ni création à un compte d'opérateur sans droit", async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: OP.id, permissions: ['37a'] };
        const { fetchFn } = connecte({ 'GET /operateurs': () => json(page([OP])), 'GET /reseaux': () => json(page([RESEAU])) }, moi);
        rendreApp(fetchFn, '/reseaux');
        expect(await screen.findByText('Agences de Pikine')).toBeInTheDocument();
        expect(screen.queryByLabelText('Opérateur')).toBeNull();
        expect(screen.queryByRole('link', { name: /Nouveau réseau/ })).toBeNull();
    });
});
describe('Logo', () => {
    afterEach(() => vi.restoreAllMocks());
    it("dépose, remplace et supprime le logo d'un opérateur", async () => {
        URL.createObjectURL = vi.fn(() => 'blob:logo');
        URL.revokeObjectURL = vi.fn();
        let logo = false;
        const { fetchFn, appels } = connecte({
            'GET /operateurs/:id': () => json(OP),
            'GET /operateurs/:id/logo': () => (logo ? new Response('png', { headers: { 'Content-Type': 'image/png' } })
                : json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404)),
            'PUT /operateurs/:id/logo': () => { logo = true; return new Response(null, { status: 204 }); },
            'DELETE /operateurs/:id/logo': () => { logo = false; return new Response(null, { status: 204 }); },
        });
        rendreApp(fetchFn, `/operateurs/${OP.id}`);
        const zone = await screen.findByRole('region', { name: 'Logo' });
        expect(within(zone).getByText('Aucun logo')).toBeInTheDocument();
        const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
        fireEvent.change(within(zone).getByLabelText(/Déposer un logo/), { target: { files: [svg] } });
        expect(await within(zone).findByText('Logo enregistré.')).toBeInTheDocument();
        expect(await within(zone).findByRole('img', { name: 'Logo actuel' })).toHaveAttribute('src', 'blob:logo');
        const put = appels.find((a) => a.methode === 'PUT');
        expect(put.chemin).toBe(`/operateurs/${OP.id}/logo`);
        await userEvent.click(within(zone).getByRole('button', { name: /Supprimer le logo/ }));
        expect(await within(zone).findByText('Logo supprimé.')).toBeInTheDocument();
        expect(await within(zone).findByText('Aucun logo')).toBeInTheDocument();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo');
    });
    it('refuse un format non accepté et affiche le refus du serveur', async () => {
        const { fetchFn } = connecte({
            'GET /operateurs/:id': () => json(OP),
            'GET /operateurs/:id/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
            'PUT /operateurs/:id/logo': () => json({ type: 'urn:x', title: 'x', status: 413, code: 'FICHIER_TROP_GROS' }, 413),
        });
        rendreApp(fetchFn, `/operateurs/${OP.id}`);
        const zone = await screen.findByRole('region', { name: 'Logo' });
        const champ = within(zone).getByLabelText(/Déposer un logo/);
        fireEvent.change(champ, { target: { files: [new File(['GIF'], 'logo.gif', { type: 'image/gif' })] } });
        expect(await within(zone).findByRole('alert')).toHaveTextContent('Format non accepté : PNG, JPG ou SVG.');
        fireEvent.change(champ, { target: { files: [new File(['png'], 'logo.png', { type: 'image/png' })] } });
        await waitFor(() => expect(within(zone).getByRole('alert')).not.toHaveTextContent('Format non accepté'));
    });
    it("n'accepte pas le SVG pour le logo d'une compagnie", async () => {
        const { fetchFn } = connecte({
            'GET /catalogue/compagnies/AXA': () => json({ code: 'AXA', nom: 'Axa Senegal', actif: true, logo: null, nombreProduitsActifs: 1, version: 0 }),
            'GET /catalogue/compagnies/AXA/logo': () => json({ code: 'RESSOURCE_INTROUVABLE', status: 404 }, 404),
            'GET /catalogue/compagnies/AXA/produits': () => json([]),
            'GET /catalogue/produits': () => json([]),
        });
        rendreApp(fetchFn, '/compagnies/AXA');
        const zone = await screen.findByRole('region', { name: 'Logo' });
        expect(within(zone).getByText(/PNG ou JPG, 1 Mo maximum/)).toBeInTheDocument();
        fireEvent.change(within(zone).getByLabelText(/Déposer un logo/), { target: { files: [new File(['<svg/>'], 'l.svg', { type: 'image/svg+xml' })] } });
        expect(await within(zone).findByRole('alert')).toHaveTextContent('Format non accepté : PNG ou JPG.');
    });
});
