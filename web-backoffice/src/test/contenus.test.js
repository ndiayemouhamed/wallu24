import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { verifierPromotion } from '../contenus/Promotions';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME), ...routes });
}
const TABLEAU = {
    du: '2026-11-02', au: '2026-12-01', ventes: { nombre: 12, montant: 615000 }, ventesDuJour: { nombre: 2, montant: 102500 }, contratsActifs: 40,
    paiementsDuJour: { total: 3, confirmes: 2, enAttente: 1, echoues: 0, rembourses: 0, montantConfirme: 102500, parMoyen: [{ moyen: 'WAVE', nombre: 3, montant: 102500 }] },
    parCompagnie: [{ compagnie: 'AXA', nom: 'Axa Senegal', nombre: 12, montant: 615000 }],
    parJour: [{ jour: '2026-12-01', nombre: 2, montant: 102500 }],
};
describe('Promotions', () => {
    it('contrôle la période', () => {
        expect(verifierPromotion({ titre: 'A', texte: '', compagnie: '', debut: '2026-12-05', fin: '2026-12-01', ordre: '0', actif: true }))
            .toEqual({ titre: '2 caractères minimum.', fin: 'Au plus tôt le jour de début.', ordre: 'Nombre entier, 1 en premier.' });
    });
    it('crée une promotion', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contenus/promotions': () => json([]),
            'GET /catalogue/compagnies': () => json([{ code: 'AXA', nom: 'Axa Senegal' }]),
            'POST /contenus/promotions': (_r, c) => json({ id: '77777777-7777-7777-7777-777777777777', ...c, enCours: true, image: null, version: 0, modifieLe: '2026-12-01T10:00:00Z' }, 201),
        });
        rendreApp(fetchFn, '/promotions');
        await userEvent.click(await screen.findByRole('button', { name: 'Nouvelle promotion' }));
        await userEvent.type(screen.getByLabelText(/^Titre/), 'Tabaski -10 %');
        await userEvent.selectOptions(screen.getByLabelText('Compagnie mise en avant'), 'AXA');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/contenus/promotions')?.corps)
            .toMatchObject({ titre: 'Tabaski -10 %', compagnie: 'AXA', ordre: 1, actif: true, version: null }));
        expect(await screen.findByText('Promotion créée.')).toBeInTheDocument();
    });
});
describe('Tableau de bord', () => {
    it('affiche les ventes et les paiements du jour', async () => {
        const { fetchFn } = connecte({ 'GET /tableau-de-bord': () => json(TABLEAU) });
        rendreApp(fetchFn, '/tableau-de-bord');
        expect(await screen.findByText('615 000 FCFA')).toBeInTheDocument();
        expect(screen.getByText('2 / 3')).toBeInTheDocument();
        expect(screen.getByText('40')).toBeInTheDocument();
    });
});
