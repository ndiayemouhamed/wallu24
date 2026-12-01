import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';

const ID = '33333333-3333-3333-3333-333333333333';
const PAIEMENT_ID = '44444444-4444-4444-4444-444444444444';
const CONTRAT = {
  id: ID, numero: 'W24-AUTO-2026-000007', statut: 'ACTIF', compagnie: { code: 'AXA', nom: 'Axa Senegal' },
  vehicule: { categorie: 1, energie: 'ESSENCE', puissanceFiscaleCv: 8, remorque: false, nombrePlaces: 5, valeurNeuve: 9000000, valeurDeclaree: 6000000, immatriculation: 'DK-1234-AB', annee: 2019 },
  lignes: [{ garantie: { code: 'RC', libelle: 'Responsabilité civile' }, statut: 'ACCORDEE', montant: 40271 }],
  dateDebut: '2026-12-02', dateFin: '2027-12-01', totalPaye: 51250, assure: { prenom: 'Awa', nom: 'Diop', telephone: '+221771234567' },
  reseau: null, attestationDisponible: true, creeLe: '2026-12-01T10:00:00Z', paiement: { moyen: 'WAVE', payeLe: '2026-12-01T10:05:00Z' }, annulation: null,
};
const PAIEMENT = { id: PAIEMENT_ID, moyen: 'WAVE', statut: 'CONFIRME', montant: 51250, telephone: '+221771234567', simulateur: true, reference: 'SIM-1',
  creeLe: '2026-12-01T10:04:00Z', confirmeLe: '2026-12-01T10:05:00Z', remboursement: null,
  notifications: [{ recueLe: '2026-12-01T10:05:00Z', prestataire: 'SIMULATEUR', reference: 'SIM-1', traitee: true }] };
const PIECES = [{ type: 'CARTE_GRISE_RECTO', typeContenu: 'image/jpeg', taille: 204800, deposeLe: '2026-12-01T09:58:00Z' }];

function connecte(routes: Parameters<typeof fauxServeur>[0], moi = MOI_PLATEFORME) {
  sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
  return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), 'GET /catalogue/compagnies': () => json([]), ...routes });
}

describe('Contrats', () => {
  it('liste les contrats et filtre par statut', async () => {
    const { fetchFn, appels } = connecte({ 'GET /contrats': () => json({ contenu: [CONTRAT], page: 0, taille: 20, totalElements: 1, totalPages: 1 }) });
    rendreApp(fetchFn, '/contrats');
    expect(await screen.findByRole('link', { name: 'W24-AUTO-2026-000007' })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Statut'), 'ANNULE');
    await waitFor(() => expect(appels.some((a) => a.methode === 'GET' && a.chemin === '/contrats' && a.query.get('statut') === 'ANNULE')).toBe(true));
  });

  it('affiche la fiche : pièces, paiements et notifications', async () => {
    const { fetchFn } = connecte({
      [`GET /contrats/${ID}`]: () => json(CONTRAT),
      [`GET /contrats/${ID}/pieces`]: () => json(PIECES),
      [`GET /contrats/${ID}/paiements`]: () => json([PAIEMENT]),
    });
    rendreApp(fetchFn, `/contrats/${ID}`);
    expect(await screen.findByText('Carte grise (recto)')).toBeInTheDocument();
    expect(await screen.findByText(/SIMULATEUR · SIM-1/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ouvrir/ })).toBeInTheDocument();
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
      motif: 'Doublon', remboursement: { reference: 'WAVE-RBT-1', montant: 51250 } }));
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
    expect(screen.queryByRole('button', { name: /Ouvrir/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Annuler ce contrat' })).toBeNull();
  });
});
