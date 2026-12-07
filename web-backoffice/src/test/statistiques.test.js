import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { menuPour } from '../cadre/menu';
import { resumeNavigateur } from '../statistiques/Connexions';
import { csvActivite, graduations } from '../statistiques/GraphiqueActivite';
import { abandon } from '../statistiques/Statistiques';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME), ...routes });
}
const STATISTIQUES = {
    du: '2026-11-02', au: '2026-12-01',
    utilisateurs: { inscrits: 1250, nouveaux: 84, actifs: 410, visiteurs: 530, appareils: 980, sessions: 3120 },
    parJour: [{ jour: '2026-11-30', nouveaux: 3, actifs: 40, visiteurs: 48, appareils: 90 }, { jour: '2026-12-01', nouveaux: 5, actifs: 52, visiteurs: 47, appareils: 101 }],
    entonnoir: [
        { etape: 'simulation_commencee', sessions: 600 }, { etape: 'vehicule_renseigne', sessions: 480 },
        { etape: 'simulation_lancee', sessions: 400 }, { etape: 'offre_choisie', sessions: 220 }, { etape: 'devis_cree', sessions: 150 },
        { etape: 'pieces_deposees', sessions: 90 }, { etape: 'paiement_lance', sessions: 70 }, { etape: 'paiement_reussi', sessions: 60 },
    ],
    ecrans: [{ ecran: '/simulation/offres', vues: 900, appareils: 300 }],
    parPlateforme: { android: 800, ios: 120, web: 60 },
};
const CONNEXIONS = {
    page: 0, taille: 50, totalElements: 2, totalPages: 1,
    contenu: [
        { le: '2026-12-01T08:42:10Z', action: 'IAM.CONNEXION', resultat: 'ECHEC', canal: 'TELEPHONE_PIN', raison: 'SECRET_INCORRECT',
            adresseIp: '41.82.10.5', appareil: 'Samsung SM-A155F · Android 14', navigateur: 'okhttp/4.12.0',
            compte: { id: '11111111-1111-1111-1111-111111111111', login: null, telephone: '+221771234567', client: true } },
        { le: '2026-12-01T09:05:00Z', action: 'IAM.CONNEXION', resultat: 'SUCCES', canal: 'LOGIN_MOT_DE_PASSE', raison: null,
            adresseIp: '196.207.1.2', appareil: null, navigateur: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
            compte: { id: '22222222-2222-2222-2222-222222222222', login: 'awa.diop', telephone: null, client: false } },
    ],
    synthese: { reussies: 1, echouees: 1, blocages: 0, comptes: 1,
        parHeure: Array.from({ length: 24 }, (_, h) => ({ heure: h, reussies: h === 9 ? 1 : 0, echouees: h === 8 ? 1 : 0 })) },
};
describe('Statistiques', () => {
    it("réserve les statistiques à la plateforme", () => {
        const entrees = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.map((e) => e.id)));
        expect(entrees(MOI_PLATEFORME)).toEqual(expect.arrayContaining(['statistiques', 'connexions']));
        const gestionnaire = { ...MOI_PLATEFORME, profils: ['GESTIONNAIRE_OPERATEUR'], operateurId: '11111111-1111-1111-1111-111111111111', permissions: ['44ar'] };
        expect(entrees(gestionnaire)).not.toContain('connexions');
    });
    it('calcule les abandons entre deux étapes', () => {
        expect(abandon(undefined, 10)).toBeNull();
        expect(abandon(0, 0)).toBeNull();
        expect(abandon(400, 220)).toBe(45);
        expect(abandon(10, 12)).toBe(0); // une étape peut être atteinte sans la précédente (renouvellement)
    });
    it("affiche les utilisateurs et l'entonnoir de souscription", async () => {
        const { fetchFn, appels } = connecte({ 'GET /statistiques': () => json(STATISTIQUES) });
        rendreApp(fetchFn, '/statistiques');
        expect(await screen.findByText('530')).toBeInTheDocument();
        expect(screen.getAllByText('Visiteurs non connectés').length).toBeGreaterThan(0);
        expect(screen.getByText('1 250 clients inscrits au total')).toBeInTheDocument();
        expect(screen.getByRole('img', { name: /Activité par jour/ })).toBeInTheDocument();
        expect(screen.getByText('Paiement réussi')).toBeInTheDocument();
        expect(screen.getByText('Simulation commencée')).toBeInTheDocument();
        expect(screen.getByText('60 · 10 %')).toBeInTheDocument();
        // Abandons depuis l'étape précédente : 600 → 480 (−20 %), 70 → 60 (−14 %).
        expect(screen.getByText('· −20 %')).toBeInTheDocument();
        expect(screen.getByText('· −14 %')).toBeInTheDocument();
        expect(screen.getByText('/simulation/offres')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: '7 jours' }));
        await waitFor(() => expect(appels.filter((a) => a.chemin === '/statistiques')).toHaveLength(2));
    });
    it('liste les connexions et filtre les refus', async () => {
        const { fetchFn, appels } = connecte({ 'GET /statistiques/connexions': () => json(CONNEXIONS) });
        rendreApp(fetchFn, '/connexions');
        expect(await screen.findByText('+221771234567')).toBeInTheDocument();
        expect(screen.getByText('Code ou mot de passe faux')).toBeInTheDocument();
        expect(screen.getByText('Chrome · Windows')).toBeInTheDocument();
        expect(screen.getByText('41.82.10.5')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Refusées' }));
        await waitFor(() => expect(appels.some((a) => a.chemin === '/statistiques/connexions' && a.query.get('resultat') === 'ECHEC')).toBe(true));
    });
    it('gradue l\'axe et exporte l\'activité en CSV', () => {
        expect(graduations(53)).toEqual([0, 20, 40, 60, 80]);
        expect(graduations(0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
        expect(csvActivite(STATISTIQUES.parJour).split('\r\n')[1]).toBe('2026-11-30;40;48;3');
    });
    it('résume le navigateur', () => {
        expect(resumeNavigateur('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iOS');
        expect(resumeNavigateur('okhttp/4.12.0')).toBe('Application');
        expect(resumeNavigateur(null)).toBeNull();
    });
});
