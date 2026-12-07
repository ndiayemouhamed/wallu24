import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const ID = '33333333-3333-3333-3333-333333333333';
const PAIEMENT_ID = '44444444-4444-4444-4444-444444444444';
const CONTRAT = {
    id: ID, numero: 'W24-AUTO-2026-000007', statut: 'ACTIF', compagnie: { code: 'AXA', nom: 'Axa Senegal' },
    vehicule: { categorie: 1, energie: 'ESSENCE', puissanceFiscaleCv: 8, remorque: false, nombrePlaces: 5, valeurNeuve: 9000000, valeurDeclaree: 6000000, immatriculation: 'DK-1234-AB', annee: 2019 },
    lignes: [{ garantie: { code: 'RC', libelle: 'Responsabilité civile' }, statut: 'ACCORDEE', montant: 40271 }],
    dateDebut: '2026-12-02', dateFin: '2027-12-01', totalPaye: 51250, assure: { prenom: 'Awa', nom: 'Diop', telephone: '+221771234567' },
    reseau: null, attestationDisponible: true, creeLe: '2026-12-01T10:00:00Z', paiement: { moyen: 'WAVE', payeLe: '2026-12-01T10:05:00Z' }, primeTtc: 49250, fraisOperation: 2000, annulation: null,
};
const PAIEMENT = { id: PAIEMENT_ID, moyen: 'WAVE', statut: 'CONFIRME', montant: 51250, telephone: '+221771234567', simulateur: true, reference: 'SIM-1',
    creeLe: '2026-12-01T10:04:00Z', confirmeLe: '2026-12-01T10:05:00Z', remboursement: null,
    notifications: [{ recueLe: '2026-12-01T10:05:00Z', prestataire: 'SIMULATEUR', reference: 'SIM-1', traitee: true }] };
const PIECES = [{ type: 'CARTE_GRISE_RECTO', typeContenu: 'image/jpeg', taille: 204800, deposeLe: '2026-12-01T09:58:00Z' }];
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), 'GET /catalogue/compagnies': () => json([]), ...routes });
}
describe('Suivi d\'un contrat (BO-T7, BO-T8)', () => {
    it('affiche la fiche : pièces, paiements et notifications', async () => {
        const { fetchFn } = connecte({
            [`GET /contrats/${ID}`]: () => json(CONTRAT),
            [`GET /contrats/${ID}/pieces`]: () => json(PIECES),
            [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        expect(await screen.findByText('Carte grise (recto)')).toBeInTheDocument();
        expect(await screen.findByText(/SIMULATEUR · SIM-1/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Ouvrir' })).toBeInTheDocument();
    });
    it('annule le contrat en déclarant le remboursement', async () => {
        let annule = false;
        const { fetchFn, appels } = connecte({
            [`GET /contrats/${ID}`]: () => json(annule ? { ...CONTRAT, statut: 'ANNULE', attestationDisponible: false, annulation: { le: '2026-12-01T11:00:00Z', motif: 'Doublon' } } : CONTRAT),
            [`GET /contrats/${ID}/pieces`]: () => json([]),
            [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
            [`POST /contrats/${ID}/annulation`]: () => { annule = true; return new Response(null, { status: 204 }); },
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Annuler ce contrat' }));
        await userEvent.type(screen.getByLabelText(/^Motif/), 'Doublon');
        await userEvent.click(screen.getByLabelText(/je le déclare maintenant/));
        await userEvent.type(screen.getByLabelText(/Référence du remboursement/), 'WAVE-RBT-1');
        await userEvent.click(screen.getByRole('button', { name: "Confirmer l'annulation" }));
        await waitFor(() => expect(appels.find((a) => a.chemin.endsWith('/annulation'))?.corps).toMatchObject({
            motif: 'Doublon', remboursement: { reference: 'WAVE-RBT-1', montant: 51250 }
        }));
        expect(await screen.findByText(/Contrat annulé le/)).toBeInTheDocument();
    });
    it("n'ouvre pas les pièces sans profil administrateur (BO-D7)", async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: '11111111-1111-1111-1111-111111111111', permissions: ['39sb'] };
        const { fetchFn } = connecte({
            [`GET /contrats/${ID}`]: () => json(CONTRAT),
            [`GET /contrats/${ID}/pieces`]: () => json(PIECES),
            [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
        }, moi);
        rendreApp(fetchFn, `/contrats/${ID}`);
        expect(await screen.findByText(/réservée aux administrateurs/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Ouvrir' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Annuler ce contrat' })).toBeNull();
    });
});
describe('Suivi d\'un contrat : pièces, remboursement et annulation (cas limites)', () => {
    const ANNULE = { ...CONTRAT, statut: 'ANNULE', attestationDisponible: false, annulation: { le: '2026-12-01T11:00:00Z', motif: 'Doublon' } };
    afterEach(() => vi.restoreAllMocks());
    it('ouvre une pièce dans un nouvel onglet, ou affiche le refus du serveur', async () => {
        const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null);
        URL.createObjectURL = vi.fn(() => 'blob:piece');
        let refus = false;
        const { fetchFn } = connecte({
            [`GET /contrats/${ID}`]: () => json(CONTRAT),
            [`GET /contrats/${ID}/pieces`]: () => json([...PIECES, { type: 'PERMIS', typeContenu: 'application/pdf', taille: 1500, deposeLe: '2026-12-01T09:59:00Z' }]),
            [`GET /contrats/${ID}/paiements`]: () => json([]),
            [`GET /contrats/${ID}/pieces/:type`]: () => (refus
                ? json({ type: 'urn:x', title: 'x', status: 404, code: 'RESSOURCE_INTROUVABLE' }, 404)
                : new Response('jpeg', { headers: { 'Content-Type': 'image/jpeg' } })),
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        expect(await screen.findByText(/PDF · 2 Ko/)).toBeInTheDocument();
        expect(screen.getByText('Aucun paiement.')).toBeInTheDocument();
        const [premier, second] = screen.getAllByRole('button', { name: 'Ouvrir' });
        await userEvent.click(premier);
        await waitFor(() => expect(ouvrir).toHaveBeenCalledWith('blob:piece', '_blank', 'noopener'));
        refus = true;
        await userEvent.click(second);
        expect(await screen.findByRole('alert')).toBeInTheDocument();
    });
    it('déclare le remboursement d\'un paiement d\'un contrat annulé, après contrôle de la saisie', async () => {
        let rembourse = false;
        const { fetchFn, appels } = connecte({
            [`GET /contrats/${ID}`]: () => json(ANNULE),
            [`GET /contrats/${ID}/pieces`]: () => json([]),
            [`GET /contrats/${ID}/paiements`]: () => json([rembourse
                    ? { ...PAIEMENT, remboursement: { reference: 'WAVE-RBT-9', montant: 50000, le: '2026-12-02', declarePar: 'awa.ndiaye' } }
                    : PAIEMENT]),
            [`POST /paiements/${PAIEMENT_ID}/remboursement`]: (_r, corps) => {
                if (corps.reference === 'DEJA') {
                    return json({ type: 'urn:x', title: 'x', status: 409, code: 'CONFLIT', detail: 'Référence déjà déclarée.' }, 409);
                }
                rembourse = true;
                return new Response(null, { status: 204 });
            },
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Déclarer' }));
        const montant = screen.getByLabelText(/Montant \(FCFA\)/);
        await userEvent.clear(montant);
        await userEvent.type(montant, '60000');
        await userEvent.clear(screen.getByLabelText(/Remboursé le/));
        await userEvent.click(screen.getByRole('button', { name: 'Déclarer le remboursement' }));
        expect(screen.getByText('Obligatoire.')).toBeInTheDocument();
        expect(screen.getByText(/Entre 0 et 51/)).toBeInTheDocument();
        expect(screen.getByText("Au plus aujourd'hui.")).toBeInTheDocument();
        expect(appels.some((a) => a.chemin.endsWith('/remboursement'))).toBe(false);
        await userEvent.type(screen.getByLabelText(/Référence du remboursement/), 'DEJA');
        await userEvent.clear(montant);
        await userEvent.type(montant, '50 000');
        await userEvent.type(screen.getByLabelText(/Remboursé le/), '2026-12-02');
        await userEvent.click(screen.getByRole('button', { name: 'Déclarer le remboursement' }));
        expect(await screen.findByText('Référence déjà déclarée.')).toBeInTheDocument();
        await userEvent.clear(screen.getByLabelText(/Référence du remboursement/));
        await userEvent.type(screen.getByLabelText(/Référence du remboursement/), 'WAVE-RBT-9');
        await userEvent.click(screen.getByRole('button', { name: 'Déclarer le remboursement' }));
        expect(await screen.findByText(/WAVE-RBT-9/)).toBeInTheDocument();
        expect(appels.filter((a) => a.chemin.endsWith('/remboursement')).at(-1)?.corps).toEqual({ reference: 'WAVE-RBT-9', rembourseLe: '2026-12-02', montant: 50000 });
    });
    it('laisse renoncer à la déclaration de remboursement', async () => {
        const { fetchFn } = connecte({
            [`GET /contrats/${ID}`]: () => json(ANNULE),
            [`GET /contrats/${ID}/pieces`]: () => json([]),
            [`GET /contrats/${ID}/paiements`]: () => json([{ ...PAIEMENT, statut: 'REMBOURSE', notifications: [{ ...PAIEMENT.notifications[0], traitee: false }] }]),
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        expect(await screen.findByText(/ignorée/)).toBeInTheDocument();
        expect(screen.getByText('Remboursé')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Déclarer' }));
        await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
        expect(screen.queryByRole('form', { name: 'Déclarer un remboursement' })).toBeNull();
    });
    it('affiche « À rembourser » sans droit de déclarer', async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: '11111111-1111-1111-1111-111111111111', permissions: ['39sb'] };
        const { fetchFn } = connecte({
            [`GET /contrats/${ID}`]: () => json(ANNULE),
            [`GET /contrats/${ID}/pieces`]: () => json([]),
            [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
        }, moi);
        rendreApp(fetchFn, `/contrats/${ID}`);
        expect(await screen.findByText('À rembourser')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Déclarer' })).toBeNull();
    });
    it('contrôle le motif et la référence avant d\'annuler, puis affiche le refus du serveur', async () => {
        const { fetchFn, appels } = connecte({
            [`GET /contrats/${ID}`]: () => json(CONTRAT),
            [`GET /contrats/${ID}/pieces`]: () => json([]),
            [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
            [`POST /contrats/${ID}/annulation`]: () => json({ type: 'urn:x', title: 'x', status: 409, code: 'CONFLIT', detail: 'Contrat déjà échu.' }, 409),
        });
        rendreApp(fetchFn, `/contrats/${ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Annuler ce contrat' }));
        await userEvent.click(screen.getByRole('button', { name: "Confirmer l'annulation" }));
        expect(screen.getByText('Indiquez le motif de l’annulation.')).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText(/^Motif/), 'Erreur de saisie');
        await userEvent.click(screen.getByLabelText(/je le déclare maintenant/));
        await userEvent.click(screen.getByRole('button', { name: "Confirmer l'annulation" }));
        expect(screen.getByText(/Indiquez la référence du remboursement/)).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText(/Référence du remboursement/), 'OM-1');
        await userEvent.clear(screen.getByLabelText(/Remboursé le/));
        await userEvent.type(screen.getByLabelText(/Remboursé le/), '2026-12-02');
        const montant = screen.getByLabelText(/Montant \(FCFA\)/);
        await userEvent.clear(montant);
        await userEvent.type(montant, '40 000');
        await userEvent.click(screen.getByRole('button', { name: "Confirmer l'annulation" }));
        expect(await screen.findByText('Contrat déjà échu.')).toBeInTheDocument();
        expect(appels.find((a) => a.chemin.endsWith('/annulation'))?.corps).toEqual({
            motif: 'Erreur de saisie', remboursement: { reference: 'OM-1', rembourseLe: '2026-12-02', montant: 40000 }
        });
        await userEvent.click(screen.getByRole('button', { name: 'Ne pas annuler' }));
        expect(screen.getByRole('button', { name: 'Annuler ce contrat' })).toBeInTheDocument();
    });
});
