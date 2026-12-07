import { describe, expect, it } from 'vitest';
import { creerApi } from '../api/client';
import { fauxServeur, jetons, json, MOI_PLATEFORME } from './fauxServeur';
describe('Session', () => {
    it("renouvelle l'access token une seule fois quand plusieurs requêtes reçoivent 401", async () => {
        let acceptes = 'acces-2';
        const { fetchFn, appels } = fauxServeur({
            'GET /me': (r) => (r.headers.get('Authorization') === `Bearer ${acceptes}` ? json(MOI_PLATEFORME) : json({ code: 'NON_AUTHENTIFIE', status: 401 }, 401)),
            'POST /auth/refresh': () => json(jetons(2)),
        });
        const api = creerApi('http://test/api', fetchFn);
        api.session.enregistrer(jetons(1));
        const [a, b] = await Promise.all([api.client.GET('/me'), api.client.GET('/me')]);
        expect(a.data?.login).toBe('awa.ndiaye');
        expect(b.data?.login).toBe('awa.ndiaye');
        expect(appels.filter((x) => x.chemin === '/auth/refresh')).toHaveLength(1);
        acceptes = 'aucun';
    });
    it('prévient quand le refresh est refusé et oublie les jetons', async () => {
        const { fetchFn } = fauxServeur({
            'GET /me': () => json({ code: 'NON_AUTHENTIFIE', status: 401 }, 401),
            'POST /auth/refresh': () => json({ code: 'REFRESH_TOKEN_INVALIDE', status: 401 }, 401),
        });
        const api = creerApi('http://test/api', fetchFn);
        api.session.enregistrer(jetons(1));
        let perdue = false;
        api.session.surPerte(() => (perdue = true));
        const { response } = await api.client.GET('/me');
        expect(response.status).toBe(401);
        expect(perdue).toBe(true);
        expect(api.session.refreshToken()).toBeNull();
    });
});
