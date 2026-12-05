import { aGarder, cheminsReprise, DUREE_BROUILLON_MS, lireBrouillon, resumeBrouillon } from '../simulation/brouillon';
import { REPONSES_VIDES } from '../simulation/regles';
import { VOITURE } from './outils';

const maintenant = Date.parse('2026-12-05T10:00:00Z');
const texte = (changement: Record<string, unknown> = {}) =>
  JSON.stringify({ reponses: VOITURE, etape: '/simulation/formules', enregistreLe: '2026-12-04T10:00:00Z', ...changement });

describe('brouillon de simulation', () => {
  it('se relit tel quel', () => {
    expect(lireBrouillon(texte(), maintenant)?.etape).toBe('/simulation/formules');
  });
  it('est oublié s’il est vide, illisible, trop ancien ou à une étape inconnue', () => {
    expect(lireBrouillon(null, maintenant)).toBeNull();
    expect(lireBrouillon('', maintenant)).toBeNull();
    expect(lireBrouillon('{pas du json', maintenant)).toBeNull();
    expect(lireBrouillon(texte({ etape: '/souscription/nouveau' }), maintenant)).toBeNull();
    expect(lireBrouillon(texte({ enregistreLe: new Date(maintenant - DUREE_BROUILLON_MS - 1).toISOString() }), maintenant)).toBeNull();
    expect(lireBrouillon(texte({ reponses: REPONSES_VIDES }), maintenant)).toBeNull();
  });
  it('n’est gardé qu’une fois le véhicule commencé', () => {
    expect(aGarder(REPONSES_VIDES)).toBe(false);
    expect(aGarder({ ...REPONSES_VIDES, brancheId: 1, categorie: 1 })).toBe(false);
    expect(aGarder({ ...REPONSES_VIDES, brancheId: 1, categorie: 1, carburant: 'DIESEL' })).toBe(true);
  });
  it('reprend en gardant le retour arrière', () => {
    expect(cheminsReprise('/simulation/vehicule')).toEqual(['/simulation/vehicule']);
    expect(cheminsReprise('/simulation/garanties')).toEqual(['/simulation/vehicule', '/simulation/formules', '/simulation/garanties']);
    expect(cheminsReprise('/simulation/offres')).toEqual(['/simulation/vehicule', '/simulation/formules', '/simulation/offres']);
  });
  it('résume la voiture', () => {
    expect(resumeBrouillon(VOITURE)).toMatch(/^Essence · 8 CV · 6\s000\s000\sF$/);
    expect(resumeBrouillon({ ...VOITURE, carburant: null, valeurDeclaree: '' })).toBe('8 CV');
  });
});
