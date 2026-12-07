import { describe, expect, it } from 'vitest';
import { menuPour } from '../cadre/menu';
import { MOI_PLATEFORME } from './fauxServeur';
const entrees = (moi) => menuPour(moi).flatMap((s) => s.groupes.flatMap((g) => g.entrees.map((e) => e.id)));
describe('Menu', () => {
    it('ouvre opérateurs et réseaux à la plateforme', () => {
        expect(entrees(MOI_PLATEFORME)).toEqual(expect.arrayContaining(['operateurs', 'reseaux']));
    });
    it('ouvre opérateurs et réseaux à un compte rattaché à un opérateur', () => {
        const moi = { ...MOI_PLATEFORME, profils: ['ADMIN_OPERATEUR'], operateurId: '00000000-0000-0000-0000-0000000000aa' };
        expect(entrees(moi)).toEqual(expect.arrayContaining(['operateurs', 'reseaux']));
    });
    it("cache opérateurs, réseaux et contrats à un compte sans opérateur, mais garde les écrans « bientôt »", () => {
        const ids = entrees({ ...MOI_PLATEFORME, profils: ['CLIENT'], operateurId: null });
        expect(ids).not.toContain('operateurs');
        expect(ids).not.toContain('reseaux');
        expect(ids).not.toContain('contrats');
        expect(ids).toContain('commissions');
    });
});
