import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
describe('Connexion', () => {
    it('redirige vers la connexion sans session', async () => {
        const { fetchFn } = fauxServeur({});
        rendreApp(fetchFn, '/operateurs');
        expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
    });
    it('refuse un mot de passe trop court sans appeler le serveur', async () => {
        const { fetchFn, appels } = fauxServeur({});
        rendreApp(fetchFn, '/connexion');
        await userEvent.type(await screen.findByLabelText('Login'), 'awa.ndiaye');
        await userEvent.type(screen.getByLabelText('Mot de passe'), 'court');
        await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
        expect(screen.getByRole('alert')).toHaveTextContent('12 caractères minimum');
        expect(appels.filter((a) => a.chemin === '/auth/login')).toHaveLength(0);
    });
    it('affiche un message neutre si les identifiants sont refusés', async () => {
        const { fetchFn } = fauxServeur({
            'POST /auth/login': () => json({ type: 'urn:walloo24:erreur:identifiants-invalides', title: 'x', status: 401, code: 'IDENTIFIANTS_INVALIDES' }, 401),
        });
        rendreApp(fetchFn, '/connexion');
        await userEvent.type(await screen.findByLabelText('Login'), 'awa.ndiaye');
        await userEvent.type(screen.getByLabelText('Mot de passe'), 'mauvais-mot-de-passe');
        await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Login ou mot de passe incorrect');
    });
    it('ouvre la session, affiche le compte et la retrouve après rechargement', async () => {
        const { fetchFn, appels } = fauxServeur({
            'POST /auth/login': (_r, corps) => {
                expect(corps).toMatchObject({ type: 'LOGIN_MOT_DE_PASSE', login: 'awa.ndiaye' });
                return json(jetons(1));
            },
            'POST /auth/refresh': () => json(jetons(2)),
            'GET /me': () => json(MOI_PLATEFORME),
        });
        const { unmount } = rendreApp(fetchFn, '/connexion');
        await userEvent.type(await screen.findByLabelText('Login'), 'awa.ndiaye');
        await userEvent.type(screen.getByLabelText('Mot de passe'), 'Mot-de-passe-42!');
        await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
        expect(await screen.findByText('Administrateur plateforme')).toBeInTheDocument();
        expect(appels.find((a) => a.chemin === '/me')?.auth).toBe('Bearer acces-1');
        // Rechargement : le refresh token gardé dans l'onglet rouvre la session.
        unmount();
        rendreApp(fetchFn, '/');
        expect(await screen.findByRole('heading', { name: 'Bienvenue' })).toBeInTheDocument();
        expect(appels.filter((a) => a.chemin === '/auth/refresh')).toHaveLength(1);
    });
    it('se déconnecte et révoque le refresh token', async () => {
        sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
        const { fetchFn, appels } = fauxServeur({
            'POST /auth/refresh': () => json(jetons(2)),
            'GET /me': () => json(MOI_PLATEFORME),
            'POST /auth/logout': () => new Response(null, { status: 204 }),
        });
        rendreApp(fetchFn, '/');
        await userEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
        expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
        expect(appels.some((a) => a.chemin === '/auth/logout')).toBe(true);
        expect(sessionStorage.getItem('walloo24.refresh')).toBeNull();
    });
});
