import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { lirePourcent } from '../parametres/ParametresSouscription';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const PARAMETRES = { fraisOperationDefaut: 5, validiteDevisMinutes: 30, conservationDevisJours: 15,
    moyensPaiement: ['WAVE', 'ORANGE_MONEY', 'FREE_MONEY', 'CARTE'], modifieLe: null, modifiePar: null };
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
describe('Paramètres de la souscription', () => {
    it('lit un pourcentage', () => {
        expect(lirePourcent('4,5')).toBe(4.5);
        expect(lirePourcent('100')).toBe(100);
        expect(lirePourcent('100,5')).toBeNull();
        expect(lirePourcent('1,234')).toBeNull();
    });
    it('retire un moyen de paiement et change la validité', async () => {
        const { fetchFn, appels } = connecte({
            'GET /parametres/souscription': () => json(PARAMETRES),
            'PUT /parametres/souscription': (_r, corps) => json({ ...PARAMETRES, ...corps, modifieLe: '2026-12-01T10:00:00Z', modifiePar: 'awa.ndiaye' }),
        });
        rendreApp(fetchFn, '/parametres');
        await userEvent.click(await screen.findByLabelText('Carte bancaire'));
        const validite = screen.getByLabelText(/Validité d'un devis/);
        await userEvent.clear(validite);
        await userEvent.type(validite, '45');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({
            fraisOperationDefaut: 5, validiteDevisMinutes: 45, conservationDevisJours: 15, moyensPaiement: ['WAVE', 'ORANGE_MONEY', 'FREE_MONEY']
        }));
        expect(await screen.findByText(/par awa.ndiaye/)).toBeInTheDocument();
    });
    it('reste en lecture seule hors plateforme', async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], permissions: ['36a'], operateurId: '11111111-1111-1111-1111-111111111111' };
        const { fetchFn } = connecte({ 'GET /parametres/souscription': () => json(PARAMETRES) }, moi);
        rendreApp(fetchFn, '/parametres');
        expect(await screen.findByText(/Seul un administrateur plateforme/)).toBeInTheDocument();
        expect(screen.getByLabelText('Wave')).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
    });
});
