import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { verifierCode } from '../contenus/CodesPromo';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const CODE = { code: 'TABASKI', libelle: 'Tabaski', pourcentage: 20, debut: '2026-01-01', fin: '2099-12-31', maxUtilisations: 100,
    actif: true, origine: 'PROMO', ajouts: 12, utilisations: 7, version: 0, creeLe: '2026-12-01T10:00:00Z' };
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME),
        'GET /contenus/parrainage': () => json({ pourcentage: 50, validiteJours: 90 }), ...routes });
}
describe('Codes promo', () => {
    it('vérifie la saisie', () => {
        const ok = { code: 'NOEL-2026', libelle: 'Noël', pourcentage: '15', debut: '2026-12-20', fin: '2026-12-31', max: '', actif: true };
        expect(verifierCode(ok)).toEqual({});
        expect(Object.keys(verifierCode({ ...ok, code: 'a b', pourcentage: '0', fin: '2026-12-01', max: '0' }))).toEqual(['code', 'pourcentage', 'fin', 'max']);
    });
    it('liste les codes et en crée un', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contenus/codes-promo': () => json([CODE]),
            'POST /contenus/codes-promo': (_r, corps) => json({ ...CODE, ...corps, ajouts: 0, utilisations: 0 }, 201),
        });
        rendreApp(fetchFn, '/codes-promo');
        const ligne = (await screen.findByText('TABASKI')).closest('tr');
        expect(within(ligne).getByText('-20 %')).toBeInTheDocument();
        expect(within(ligne).getByText(/7 \/ 100/)).toBeInTheDocument();
        expect(within(ligne).getByText('En cours')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Nouveau code/ }));
        await userEvent.type(screen.getByLabelText(/^Code/), 'noel-2026');
        await userEvent.type(screen.getByLabelText(/^Libellé/), 'Noël');
        const pct = screen.getByLabelText(/^Réduction/);
        await userEvent.clear(pct);
        await userEvent.type(pct, '15');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/contenus/codes-promo')?.corps)
            .toMatchObject({ code: 'NOEL-2026', libelle: 'Noël', pourcentage: 15, maxUtilisations: null, actif: true }));
        expect(await screen.findByText('Code NOEL-2026 créé.')).toBeInTheDocument();
    });
    it('règle la récompense du parrainage', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contenus/codes-promo': () => json([]),
            'PUT /contenus/parrainage': (_r, corps) => json(corps),
        });
        rendreApp(fetchFn, '/codes-promo');
        const pct = await screen.findByLabelText(/Récompense du parrain/);
        await waitFor(() => expect(pct).toHaveValue('50'));
        await userEvent.clear(pct);
        await userEvent.type(pct, '30');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le parrainage' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({ pourcentage: 30, validiteJours: 90 }));
        expect(await screen.findByText(/Récompense enregistrée/)).toBeInTheDocument();
    });
});
