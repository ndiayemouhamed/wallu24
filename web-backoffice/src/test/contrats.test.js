import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPour } from '../cadre/menu';
import { moisRecents } from '../contrats/outils';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const C = {
    id: '44444444-4444-4444-4444-444444444444', numero: 'W24-AUTO-2026-000412', statut: 'ACTIF',
    compagnie: { code: 'AXA', nom: 'AXA Assurances' },
    vehicule: { categorie: 1, energie: 'ESSENCE', puissanceFiscaleCv: 8, remorque: false, nombrePlaces: 5, valeurNeuve: 9000000,
        valeurDeclaree: 6000000, immatriculation: 'DK 482 BC', annee: 2019, marque: 'Toyota' },
    lignes: [{ garantie: { code: 'RC', libelle: 'Responsabilité civile' }, statut: 'ACCORDEE', montant: 98000 },
        { garantie: { code: 'VOL', libelle: 'Vol' }, statut: 'NON_DISPONIBLE' }],
    dateDebut: '2026-11-30', dateFin: '2027-11-29', totalPaye: 120260, primeTtc: 115815, fraisOperation: 4445,
    assure: { prenom: 'Mamadou', nom: 'Diallo', telephone: '+221771234567' }, reseau: { code: 'PLATEAU', nom: 'Agences du Plateau' },
    attestationDisponible: true, creeLe: '2026-11-30T10:02:00Z', paiement: { moyen: 'WAVE', payeLe: '2026-11-30T10:03:00Z' },
};
const page = { page: 0, taille: 20, totalElements: 1, totalPages: 1, contenu: [C],
    synthese: { actifs: 412, primesTtc: 33324500, fraisOperation: 1299680, enAttentePaiement: 3 } };
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { });
});
afterEach(() => vi.restoreAllMocks());
describe('Contrats', () => {
    it('liste le mois en cours avec ses chiffres, filtre et recherche', async () => {
        const { fetchFn, appels } = connecte({ 'GET /contrats': () => json(page) });
        rendreApp(fetchFn, '/contrats');
        expect(await screen.findByRole('link', { name: /W24-AUTO-2026-000412/ })).toBeInTheDocument();
        expect(screen.getByText('412')).toBeInTheDocument();
        expect(screen.getByText(/33\s324\s500 F/)).toBeInTheDocument();
        expect(screen.getByText('Agences du Plateau')).toBeInTheDocument();
        expect(screen.getByText('Wave')).toBeInTheDocument();
        const mois = moisRecents()[0];
        expect(appels.find((a) => a.chemin === '/contrats')?.query.get('du')).toBe(mois.du);
        expect(appels.find((a) => a.chemin === '/contrats')?.query.get('au')).toBe(mois.au);
        await userEvent.click(screen.getByRole('button', { name: 'En attente' }));
        await waitFor(() => expect(appels.at(-1)?.query.get('statut')).toBe('EN_ATTENTE_PAIEMENT'));
        await userEvent.selectOptions(screen.getByLabelText('Période'), 'tout');
        await waitFor(() => expect(appels.at(-1)?.query.has('du')).toBe(false));
        await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher un contrat' }), 'DK-482');
        await waitFor(() => expect(appels.at(-1)?.query.get('q')).toBe('DK-482'), { timeout: 2000 });
    });
    it('exporte en CSV avec les mêmes filtres', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contrats': () => json(page),
            'GET /contrats/export': () => new Response('﻿Numéro;Souscrit le\r\n', { headers: { 'Content-Type': 'text/csv' } }),
        });
        rendreApp(fetchFn, '/contrats?statut=ACTIF');
        await screen.findByRole('link', { name: /W24-AUTO-2026-000412/ });
        await userEvent.click(screen.getByRole('button', { name: 'Exporter' }));
        await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
        const appel = appels.find((a) => a.chemin === '/contrats/export');
        expect(appel?.query.get('statut')).toBe('ACTIF');
        expect(appel?.query.get('du')).toBe(moisRecents()[0].du);
    });
    it('affiche la fiche et télécharge l\'attestation', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contrats/:id': () => json(C),
            'GET /contrats/:id/attestation': () => new Response('%PDF-', { headers: { 'Content-Type': 'application/pdf' } }),
        });
        rendreApp(fetchFn, `/contrats/${C.id}`);
        expect(await screen.findByRole('heading', { name: /W24-AUTO-2026-000412/ })).toBeInTheDocument();
        expect(screen.getByText('Mamadou Diallo')).toBeInTheDocument();
        expect(screen.getByText('Non proposée')).toBeInTheDocument();
        expect(screen.getByText(/120\s260 F/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Attestation' }));
        await waitFor(() => expect(appels.some((a) => a.chemin === `/contrats/${C.id}/attestation`)).toBe(true));
        await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
    });
    it('affiche la catégorie en clair, l’usage, et pour une moto l’engin et la cylindrée', async () => {
        const moto = { ...C, vehicule: { ...C.vehicule, categorie: 5, cylindreeCm3: 125, engin: 'MOTO', usage: 'PROFESSIONNEL' } };
        const { fetchFn } = connecte({
            'GET /contrats/:id': () => json(moto),
            'GET /simulations/auto/categories': () => json([
                { numero: 1, categorie: 'CAT1', titre: 'Automobile', libelle: 'Véhicules particuliers', disponible: true },
                { numero: 5, categorie: 'CAT5', titre: 'Moto (2, 3, 4 roues)', libelle: 'Véhicules Moto', disponible: true }
            ]),
        });
        rendreApp(fetchFn, `/contrats/${C.id}`);
        expect(await screen.findByText('Moto (2, 3, 4 roues) (cat. 5)')).toBeInTheDocument();
        expect(screen.getByText('Professionnel')).toBeInTheDocument();
        expect(screen.getByText('125 cm³')).toBeInTheDocument();
        expect(screen.queryByText('8 CV')).not.toBeInTheDocument();
    });
    it("n'ouvre le menu Contrats qu'aux comptes qui suivent la base contrats", () => {
        const ids = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.filter((e) => e.route).map((e) => e.id)));
        expect(ids(MOI_PLATEFORME)).toContain('contrats');
        const operateur = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: '00000000-0000-0000-0000-0000000000aa' };
        expect(ids({ ...operateur, permissions: ['39sb'] })).toContain('contrats');
        expect(ids({ ...operateur, permissions: [] })).not.toContain('contrats');
    });
});
