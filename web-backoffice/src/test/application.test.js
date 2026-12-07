import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { menuPour } from '../cadre/menu';
import { verifierFonctionnalite, verifierSeuils } from '../contenus/Application';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
import { rendreApp } from './rendu';
function connecte(routes) {
    sessionStorage.setItem('walloo24.refresh', jetons(1).refreshToken);
    return fauxServeur({ 'POST /auth/refresh': () => json(jetons(2)), 'GET /me': () => json(MOI_PLATEFORME), ...routes });
}
const FLAG = { code: 'declaration_sinistre', libelle: 'Déclaration de sinistre', actif: true, android: true, ios: true, web: false,
    versionMin: '1.2.0', pourcentage: 20, version: 3, modifieLe: '2026-12-03T10:00:00Z' };
describe("Pilotage de l'application", () => {
    it('réserve les écrans à la plateforme', () => {
        const ids = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.map((e) => e.id)));
        expect(ids(MOI_PLATEFORME)).toEqual(expect.arrayContaining(['fonctionnalites', 'mises-a-jour']));
        const operateur = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: '00000000-0000-0000-0000-0000000000aa', permissions: ['42gp'] };
        expect(ids(operateur)).not.toContain('fonctionnalites');
    });
    it('contrôle la saisie', () => {
        const base = { code: 'ok_flag', libelle: 'Ok', description: '', actif: true, android: true, ios: false, web: false, versionMin: '', pourcentage: '100' };
        expect(verifierFonctionnalite(base, true)).toEqual({});
        expect(Object.keys(verifierFonctionnalite({ ...base, code: 'Mauvais-Code', versionMin: '1.2', pourcentage: '120', android: false }, true)))
            .toEqual(['code', 'versionMin', 'pourcentage', 'plateformes']);
        expect(verifierSeuils({ buildMinimum: '10', buildConseille: '8', lien: 'http://x' })).toEqual({
            buildConseille: 'Au moins le build minimum.', lien: 'Adresse https://…'
        });
        expect(verifierSeuils({ buildMinimum: '', buildConseille: '', lien: '' })).toEqual({});
    });
    it('liste et modifie un feature flag', async () => {
        const { fetchFn, appels } = connecte({
            'GET /application/fonctionnalites': () => json([FLAG]),
            'PUT /application/fonctionnalites/declaration_sinistre': (_r, corps) => json({ ...FLAG, ...corps, version: 4 }),
        });
        rendreApp(fetchFn, '/fonctionnalites');
        expect(await screen.findByText('Déclaration de sinistre')).toBeInTheDocument();
        expect(screen.getByText('20 %')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Modifier' }));
        const part = screen.getByLabelText(/Part des téléphones/);
        await userEvent.clear(part);
        await userEvent.type(part, '100');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toMatchObject({
            code: 'declaration_sinistre', pourcentage: 100, versionMin: '1.2.0', web: false, version: 3
        }));
        expect(await screen.findByText(/Fonctionnalité modifiée/)).toBeInTheDocument();
    });
    it('enregistre les seuils de mise à jour', async () => {
        const { fetchFn, appels } = connecte({
            'GET /application/mises-a-jour': () => json({ android: { derniere: { numero: 20, page: 'https://expo.dev/b/1' } }, ios: {} }),
            'PUT /application/mises-a-jour': (_r, corps) => json(corps),
        });
        rendreApp(fetchFn, '/mises-a-jour');
        expect(await screen.findByText(/build 20/)).toBeInTheDocument();
        await userEvent.type(await screen.findByLabelText('Build conseillé Android'), '14');
        await userEvent.type(screen.getByLabelText('Lien de téléchargement Android'), 'https://expo.dev/apk');
        await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
        await waitFor(() => expect(appels.find((a) => a.methode === 'PUT')?.corps).toEqual({
            android: { buildMinimum: null, buildConseille: 14, lien: 'https://expo.dev/apk' },
            ios: { buildMinimum: null, buildConseille: null, lien: null }
        }));
        expect(await screen.findByText(/Seuils enregistrés/)).toBeInTheDocument();
    });
});
