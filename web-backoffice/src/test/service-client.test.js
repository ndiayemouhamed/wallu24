import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { versInternational } from '../contenus/ServiceClient';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME), ...routes });
}
describe('Service client', () => {
    it('met les numéros au format international', () => {
        expect(versInternational('33 800 10 20')).toBe('+221338001020');
        expect(versInternational('+221 77 123 45 67')).toBe('+221771234567');
        expect(versInternational('00221771234567')).toBe('+221771234567');
        expect(versInternational('')).toBe('');
        expect(versInternational('12')).toBeNull();
    });
    it('enregistre les coordonnées', async () => {
        const { fetchFn, appels } = connecte({
            'GET /contenus/assistance': () => json({}),
            'PUT /contenus/assistance': (_r, corps) => json({ ...corps, modifieLe: '2026-12-02T10:00:00Z' }),
        });
        rendreApp(fetchFn, '/service-client');
        await userEvent.type(await screen.findByLabelText('Téléphone (appel)'), '33 800 10 20');
        await userEvent.type(screen.getByLabelText('WhatsApp'), '77 123 45 67');
        await userEvent.type(screen.getByLabelText('Horaires'), 'du lundi au samedi, de 8 h à 20 h');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({
            telephone: '+221338001020', whatsapp: '+221771234567', horaires: 'du lundi au samedi, de 8 h à 20 h'
        }));
        expect(await screen.findByText(/Coordonnées enregistrées/)).toBeInTheDocument();
    });
    it('refuse un numéro invalide sans appeler le serveur', async () => {
        const { fetchFn, appels } = connecte({ 'GET /contenus/assistance': () => json({}) });
        rendreApp(fetchFn, '/service-client');
        await userEvent.type(await screen.findByLabelText('Téléphone (appel)'), '12');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        expect(await screen.findByText('Certains champs sont à corriger.')).toBeInTheDocument();
        expect(appels.filter((a) => a.methode === 'PUT')).toEqual([]);
    });
});
