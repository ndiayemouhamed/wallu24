import { useState } from 'react';
import { useSession } from '../auth/SessionContexte';
import { useChargement } from '../commun/useListe';
import { jourDakar } from './outils';

/** Étapes de l'entonnoir, dans l'ordre du parcours de souscription de l'application. */
export const ETAPES: Record<string, string> = {
  simulation_lancee: 'Simulation lancée',
  offre_choisie: 'Offre choisie',
  devis_cree: 'Devis créé',
  pieces_deposees: 'Pièces déposées',
  paiement_lance: 'Paiement lancé',
  paiement_reussi: 'Paiement réussi',
};

const PLATEFORMES: Record<string, string> = { android: 'Android', ios: 'iPhone', web: 'Web' };

const nombre = (n: number) => n.toLocaleString('fr-FR');
const pourcent = (n: number, total: number) => (total === 0 ? '—' : `${Math.round((n / total) * 100)} %`);

/** Statistiques d'usage : clients inscrits et actifs, appareils, entonnoir de souscription, écrans vus. */
export function Statistiques() {
  const { api } = useSession();
  const [periode, setPeriode] = useState<7 | 30 | 90>(30);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/statistiques', {
    params: { query: { du: jourDakar(-(periode - 1)), au: jourDakar() } } })).data, String(periode));

  const u = donnees?.utilisateurs;
  const premiere = donnees?.entonnoir[0]?.sessions ?? 0;
  const maxEtape = Math.max(1, ...(donnees?.entonnoir.map((e) => e.sessions) ?? [0]));
  const maxJour = Math.max(1, ...(donnees?.parJour.map((j) => Math.max(j.actifs, j.appareils)) ?? [0]));
  const maxEcran = Math.max(1, ...(donnees?.ecrans.map((e) => e.vues) ?? [0]));

  return (
    <section aria-labelledby="titre-statistiques" className="tableau-de-bord">
      <div className="entete-page">
        <div>
          <p className="aide">Activité · Statistiques</p>
          <h1 id="titre-statistiques" className="titre-page">Statistiques d'usage</h1>
        </div>
        <div role="group" aria-label="Période" className="segments">
          {([7, 30, 90] as const).map((n) => <button key={n} type="button" aria-pressed={periode === n} onClick={() => setPeriode(n)}>{n} jours</button>)}
        </div>
      </div>
      {!donnees || !u ? <p className="aide" aria-busy={chargement}>Chargement des statistiques…</p> : <>
        <div className="indicateurs">
          <div className="indicateur"><span>Clients inscrits</span><strong>{nombre(u.inscrits)}</strong><small>+{nombre(u.nouveaux)} sur {periode} jours</small></div>
          <div className="indicateur"><span>Clients actifs</span><strong>{nombre(u.actifs)}</strong><small>connectés sur {periode} jours</small></div>
          <div className="indicateur"><span>Appareils</span><strong>{nombre(u.appareils)}</strong>
            <small>{Object.entries(donnees.parPlateforme).map(([p, n]) => `${PLATEFORMES[p] ?? p} ${nombre(n)}`).join(' · ') || 'connectés ou non'}</small></div>
          <div className="indicateur"><span>Ouvertures de l'application</span><strong>{nombre(u.sessions)}</strong><small>sessions sur {periode} jours</small></div>
        </div>
        <div className="deux-colonnes">
          <div className="carte">
            <h2 className="titre-carte">Parcours de souscription</h2>
            <p className="aide">Sessions de l'application ayant atteint chaque étape ; le pourcentage compare à la première étape.</p>
            <ul className="barres entonnoir" aria-label="Entonnoir de souscription">
              {donnees.entonnoir.map((e) => (
                <li key={e.etape}><span>{ETAPES[e.etape] ?? e.etape}</span>
                  <span className="barre"><span style={{ width: `${(e.sessions / maxEtape) * 100}%` }} /></span>
                  <span className="chiffres">{nombre(e.sessions)} · {pourcent(e.sessions, premiere)}</span></li>
              ))}
            </ul>
          </div>
          <div className="carte">
            <h2 className="titre-carte">Écrans les plus vus</h2>
            {donnees.ecrans.length === 0 ? <p className="aide">Aucun écran vu sur la période.</p> : (
              <ul className="barres ecrans" aria-label="Écrans les plus vus">
                {donnees.ecrans.map((e) => (
                  <li key={e.ecran}><span className="code">{e.ecran}</span>
                    <span className="barre"><span style={{ width: `${(e.vues / maxEcran) * 100}%` }} /></span>
                    <span className="chiffres">{nombre(e.vues)} vues · {nombre(e.appareils)} app.</span></li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="carte">
          <h2 className="titre-carte">Activité par jour</h2>
          <div className="tableau-cadre">
            <table className="tableau compact">
              <thead><tr><th scope="col">Jour</th><th scope="col">Appareils</th><th scope="col" className="droite">Clients actifs</th><th scope="col" className="droite">Nouveaux clients</th></tr></thead>
              <tbody>
                {[...donnees.parJour].reverse().map((j) => (
                  <tr key={j.jour}>
                    <td>{new Date(j.jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                    <td><span className="barre en-ligne"><span style={{ width: `${(j.appareils / maxJour) * 100}%` }} /></span> <span className="chiffres">{nombre(j.appareils)}</span></td>
                    <td className="droite chiffres">{nombre(j.actifs)}</td>
                    <td className="droite chiffres">{nombre(j.nouveaux)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </>}
    </section>
  );
}
