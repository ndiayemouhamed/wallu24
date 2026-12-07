import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { menuPour } from '../cadre/menu';
import { zones } from '../sinistres/outils';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const SINISTRE = {
    id: 'sin-1', numero: 'SIN-2026-000027', statut: 'ENVOYEE', type: 'ACCIDENT', date: '2026-11-28', heure: '18:30', lieu: 'VDN, Dakar',
    contrat: { id: 'c-1', numero: 'W24-AUTO-2026-000398', compagnie: { code: 'ALLIANZ', nom: 'Allianz Sénégal' }, immatriculation: 'DK-3302-BB' },
    assure: { prenom: 'Mamadou', nom: 'Diallo', telephone: '+221771002233' },
    conducteur: null, tiers: { immatriculation: 'DK-1290-AB', assureur: 'AXA' }, blesses: false, constat: 'AMIABLE',
    temoins: [{ nom: 'Awa Ndiaye' }], zones: ['AVANT', 'DROITE'], circonstances: "Le taxi a freiné d'un coup.",
    photos: [{ id: 'p-1' }], suivi: [], declareLe: '2026-11-28T19:00:00Z',
};
const page = (contenu) => ({ page: 0, taille: 20, totalElements: contenu.length, totalPages: 1, contenu, compteurs: { envoyees: 2, enCours: 1, clos: 4 } });
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
describe('Sinistres', () => {
    it('apparaît dans le menu pour la plateforme et pour la permission 40gs seulement', () => {
        const entrees = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.map((e) => e.id)));
        expect(entrees(MOI_PLATEFORME)).toContain('sinistres');
        expect(entrees({ ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: 'o', permissions: ['40gs'] })).toContain('sinistres');
        expect(entrees({ ...MOI_PLATEFORME, profils: ['VENDEUR'], operateurId: 'o', permissions: [] })).not.toContain('sinistres');
        expect(zones(['AVANT', 'DROITE'])).toBe('Avant, côté droit');
    });
    it('liste les sinistres avec les compteurs et filtre par statut', async () => {
        const { fetchFn, appels } = connecte({ 'GET /sinistres': () => json(page([SINISTRE])) });
        rendreApp(fetchFn, '/sinistres');
        expect(await screen.findByText('SIN-2026-000027')).toBeTruthy();
        expect(screen.getByText('Mamadou Diallo')).toBeTruthy();
        expect(screen.getByText('DK-3302-BB')).toBeTruthy();
        expect(screen.getByText('28/11/2026 · 18:30')).toBeTruthy();
        expect(within(screen.getByRole('table')).getByText('À traiter')).toBeTruthy();
        expect(screen.getByText('4')).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'En cours' }));
        await waitFor(() => expect(appels.some((a) => a.chemin === '/sinistres' && a.query.get('statut') === 'EN_COURS')).toBe(true));
    });
    it('montre la fiche et enregistre le suivi', async () => {
        let courant = SINISTRE;
        const { fetchFn, appels } = connecte({
            'GET /sinistres/sin-1': () => json(courant),
            'GET /sinistres/sin-1/photos/p-1': () => new Response('x', { headers: { 'Content-Type': 'image/jpeg' } }),
            'POST /sinistres/sin-1/suivi': (_r, corps) => {
                const c = corps;
                courant = { ...SINISTRE, statut: c.statut, suivi: [{ statut: c.statut, message: c.message, auteur: 'Awa Ndiaye', le: '2026-11-29T09:12:00Z' }] };
                return json(courant);
            },
        });
        rendreApp(fetchFn, '/sinistres/sin-1');
        expect(await screen.findByText('Déclaré dans l\'application le 28/11/2026 · 19:00')).toBeTruthy();
        expect(screen.getByText('DK-1290-AB · AXA')).toBeTruthy();
        expect(screen.getByText('Avant, côté droit')).toBeTruthy();
        expect(screen.getByText('Constat amiable')).toBeTruthy();
        // Même statut sans message : rien à enregistrer.
        await userEvent.click(screen.getByRole('radio', { name: 'En cours' }));
        await userEvent.type(screen.getByLabelText('Message au client'), 'Un expert passe mardi.');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le suivi' }));
        expect(await screen.findByText(/Suivi enregistré/)).toBeTruthy();
        expect(screen.getByText('Pris en charge par Awa Ndiaye')).toBeTruthy();
        expect(screen.getByText('Message au client : Un expert passe mardi.')).toBeTruthy();
        expect(appels.find((a) => a.methode === 'POST' && a.chemin.endsWith('/suivi'))?.corps).toEqual({ statut: 'EN_COURS', message: 'Un expert passe mardi.' });
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le suivi' }));
        expect(await screen.findByText('Écrivez un message ou changez le statut.')).toBeTruthy();
    });
});
