import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
const CLIENT_ID = '55555555-5555-5555-5555-555555555555';
const USER_ID = '66666666-6666-6666-6666-666666666666';
const OP = '11111111-1111-1111-1111-111111111111';
const CLIENT = { id: CLIENT_ID, telephone: '+221771112233', civilite: 'MADAME', prenom: 'Fatou', nom: 'Ndiaye', email: null, type: 'PARTICULIER',
    statut: 'ACTIF', inscritLe: '2026-11-20T10:00:00Z', blocage: null, sessionsOuvertes: 1 };
const PROFILS = [
    { code: 'ADMIN_PLATEFORME', libelle: 'Administrateur plateforme', avecOperateur: false },
    { code: 'ADMIN_OPERATEUR', libelle: "Administrateur d'opérateur", avecOperateur: true },
    { code: 'GESTIONNAIRE_OPERATEUR', libelle: "Gestionnaire d'opérateur", avecOperateur: true },
];
const UTILISATEUR = { id: USER_ID, login: 'awa.diop', nom: 'Awa Diop', email: null, operateurId: OP, operateurNom: 'Walloo Dakar',
    profil: 'GESTIONNAIRE_OPERATEUR', actif: true, creeLe: '2026-12-01T08:00:00Z' };
function connecte(routes, moi = MOI_PLATEFORME) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(moi), ...routes });
}
describe('Clients', () => {
    it('bloque un client avec un motif', async () => {
        const { fetchFn, appels } = connecte({
            [`GET /clients/${CLIENT_ID}`]: () => json(CLIENT),
            'GET /contrats': () => json({ contenu: [], page: 0, taille: 100, totalElements: 0, totalPages: 0 }),
            [`PUT /clients/${CLIENT_ID}/blocage`]: () => json({ ...CLIENT, statut: 'INACTIF', sessionsOuvertes: 0,
                blocage: { le: '2026-12-01T11:00:00Z', motif: 'Fraude', par: 'admin.initial' } }),
        });
        rendreApp(fetchFn, `/clients/${CLIENT_ID}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Bloquer ce client' }));
        await userEvent.type(screen.getByLabelText(/^Motif/), 'Fraude');
        await userEvent.click(screen.getByRole('button', { name: 'Confirmer le blocage' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({ motif: 'Fraude' }));
        expect(await screen.findByText(/ses sessions sont fermées/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Débloquer' })).toBeInTheDocument();
    });
    it('cache les clients hors plateforme', async () => {
        const moi = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: OP, permissions: ['48au', '48acc'] };
        const { fetchFn } = connecte({}, moi);
        rendreApp(fetchFn, '/');
        expect(await screen.findByRole('navigation', { name: 'Menu principal' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Les clients' })).toBeNull();
    });
});
describe('Utilisateurs du back office', () => {
    it('crée un gestionnaire et affiche une fois son mot de passe provisoire', async () => {
        const { fetchFn, appels } = connecte({
            'GET /utilisateurs/profils': () => json(PROFILS),
            'GET /operateurs': () => json({ contenu: [{ id: OP, nom: 'Walloo Dakar' }], page: 0, taille: 100, totalElements: 1, totalPages: 1 }),
            'POST /utilisateurs': () => json({ utilisateur: UTILISATEUR, motDePasseProvisoire: 'Abcd-2345-efgh-67' }, 201),
            [`GET /utilisateurs/${USER_ID}`]: () => json(UTILISATEUR),
        });
        rendreApp(fetchFn, '/utilisateurs/nouveau');
        await userEvent.type(await screen.findByLabelText(/^Login/), 'Awa.Diop');
        await userEvent.selectOptions(screen.getByLabelText(/^Profil/), 'GESTIONNAIRE_OPERATEUR');
        await userEvent.click(screen.getByRole('button', { name: "Créer l'utilisateur" }));
        expect(await screen.findByText(/Choisissez l'opérateur/)).toBeInTheDocument();
        await userEvent.selectOptions(screen.getByLabelText(/^Opérateur/), OP);
        await userEvent.click(screen.getByRole('button', { name: "Créer l'utilisateur" }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'POST' && a.chemin === '/utilisateurs')?.corps).toEqual({
            login: 'awa.diop', nom: null, email: null, profil: 'GESTIONNAIRE_OPERATEUR', operateurId: OP
        }));
        expect(await screen.findByText('Abcd-2345-efgh-67')).toBeInTheDocument();
    });
    it('désactive un utilisateur', async () => {
        const { fetchFn, appels } = connecte({
            'GET /utilisateurs/profils': () => json(PROFILS),
            'GET /operateurs': () => json({ contenu: [], page: 0, taille: 100, totalElements: 0, totalPages: 0 }),
            [`GET /utilisateurs/${USER_ID}`]: () => json(UTILISATEUR),
            [`PUT /utilisateurs/${USER_ID}`]: (_r, corps) => json({ ...UTILISATEUR, ...corps }),
        });
        rendreApp(fetchFn, `/utilisateurs/${USER_ID}`);
        await screen.findByRole('heading', { name: 'awa.diop' });
        await userEvent.selectOptions(screen.getByLabelText('Statut'), 'INACTIF');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({ nom: 'Awa Diop', email: null, profil: 'GESTIONNAIRE_OPERATEUR', actif: false }));
        expect(await screen.findByText(/ses sessions sont fermées/)).toBeInTheDocument();
    });
});
