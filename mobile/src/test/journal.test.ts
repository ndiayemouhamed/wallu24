import { creerApi } from '../api/client';
import { coffreMemoire } from '../session/coffre';
import { ecranGenerique, JournalParcours, uuid } from '../suivi/journal';
import { fauxServeur } from './outils';

function journal(reponse: () => Response) {
  const { fetchFn, appels } = fauxServeur({ 'POST /evenements': reponse });
  const { client } = creerApi('http://api.test', fetchFn as never, coffreMemoire());
  let appareil: string | null = null;
  const j = new JournalParcours(client, 'android', '1.0.0', { lire: async () => appareil, ecrire: async (v) => { appareil = v; } });
  return { j, appels };
}

describe('Journal des parcours', () => {
  it("retire les identifiants des chemins d'écran", () => {
    expect(ecranGenerique('/contrats/0f2c1a3b-1111-4222-8333-444455556666/attestation')).toBe('/contrats/:id/attestation');
    expect(ecranGenerique('/souscription/pieces/42')).toBe('/souscription/pieces/:id');
    expect(ecranGenerique('/')).toBe('/');
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('envoie les événements par lot, avec appareil et session anonymes', async () => {
    const { j, appels } = journal(() => new Response(null, { status: 202 }));
    j.ecranVu('/simulation/offres');
    j.ecranVu('/simulation/offres');
    j.noter('offre_choisie', { compagnie: 'AXA' });
    await j.vider();
    expect(appels).toHaveLength(1);
    const corps = appels[0].corps as { appareil: string; session: string; plateforme: string; evenements: { nom: string; ecran?: string }[] };
    expect(corps.plateforme).toBe('android');
    expect(corps.session).toBe(j.session);
    expect(corps.evenements.map((e) => e.nom)).toEqual(['ecran_vu', 'offre_choisie']);
    expect(corps.evenements[1].ecran).toBe('/simulation/offres');
  });

  it('garde les événements sans réseau et les renvoie ensuite', async () => {
    let enLigne = false;
    const { j, appels } = journal(() => (enLigne ? new Response(null, { status: 202 }) : new Response(null, { status: 503 })));
    j.noter('simulation_lancee');
    await j.vider();
    enLigne = true;
    j.noter('devis_cree');
    await j.vider();
    expect(appels).toHaveLength(2);
    expect((appels[1].corps as { evenements: { nom: string }[] }).evenements.map((e) => e.nom)).toEqual(['simulation_lancee', 'devis_cree']);
  });
});
