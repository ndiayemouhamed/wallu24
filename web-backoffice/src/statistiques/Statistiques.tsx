import { useState } from 'react';
import { useSession } from '../auth/SessionContexte';
import { useChargement } from '../commun/useListe';
import { telecharger } from '../contrats/outils';
import { csvActivite, GraphiqueActivite } from './GraphiqueActivite';
import { jourDakar } from './outils';

/** Étapes de l'entonnoir, dans l'ordre du parcours de souscription de l'application. */
export const ETAPES: Record<string, string> = {
  simulation_commencee: 'Simulation commencée',
  vehicule_renseigne: 'Véhicule renseigné',
  simulation_lancee: 'Prix affichés',
  offre_choisie: 'Offre choisie',
  devis_cree: 'Devis créé',
  pieces_deposees: 'Pièces déposées',
  paiement_lance: 'Paiement lancé',
  paiement_reussi: 'Paiement réussi',
};

const PLATEFORMES: Record<string, string> = { android: 'Android', ios: 'iPhone', web: 'Web' };

const nombre = (n: number) => n.toLocaleString('fr-FR');
const pourcent = (n: number, total: number) => (total === 0 ? '—' : `${Math.round((n / total) * 100)} %`);

/** Part des sessions perdues entre deux étapes de l'entonnoir (null : première étape ou aucune session avant). */
export function abandon(avant: number | undefined, apres: number): number | null {
  if (avant === undefined || avant <= 0) return null;
  return Math.max(0, Math.round(((avant - apres) / avant) * 100));
}

/** Statistiques d'usage : clients inscrits et actifs, appareils, entonnoir de souscription, écrans vus. */
export function Statistiques() {
  const { api } = useSession();
  const [periode, setPeriode] = useState<7 | 30 | 90>(30);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/statistiques', {
    params: { query: { du: jourDakar(-(periode - 1)), au: jourDakar() } } })).data, String(periode));

  const u = donnees?.utilisateurs;
  const premiere = donnees?.entonnoir[0]?.sessions ?? 0;
  const maxEtape = Math.max(1, ...(donnees?.entonnoir.map((e) => e.sessions) ?? [0]));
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
          <div className="indicateur"><span><i className="point-legende serie-connectes" />Utilisateurs connectés</span><strong>{nombre(u.actifs)}</strong><small>clients connectés sur {periode} jours</small></div>
          <div className="indicateur"><span><i className="point-legende serie-visiteurs" />Visiteurs non connectés</span><strong>{nombre(u.visiteurs)}</strong><small>ont utilisé l'application sans se connecter</small></div>
          <div className="indicateur"><span><i className="point-legende serie-nouveaux" />Nouveaux inscrits</span><strong>+{nombre(u.nouveaux)}</strong><small>{nombre(u.inscrits)} clients inscrits au total</small></div>
          <div className="indicateur"><span>Ouvertures de l'application</span><strong>{nombre(u.sessions)}</strong>
            <small>{Object.entries(donnees.parPlateforme).map(([p, n]) => `${PLATEFORMES[p] ?? p} ${nombre(n)}`).join(' · ') || `sur ${periode} jours`}</small></div>
        </div>
        <section className="carte" aria-labelledby="titre-activite">
          <div className="entete-carte">
            <h2 id="titre-activite" className="titre-carte">Activité par jour</h2>
            <button type="button" className="bouton secondaire petit" onClick={() => telecharger(new Blob([csvActivite(donnees.parJour)], { type: 'text/csv;charset=utf-8' }), `activite-${donnees.du}-${donnees.au}.csv`)}>Exporter</button>
          </div>
          <GraphiqueActivite jours={donnees.parJour} />
          <details className="detail-jours">
            <summary>Voir le détail par jour</summary>
            <div className="tableau-cadre">
              <table className="tableau compact">
                <thead><tr><th scope="col">Jour</th><th scope="col" className="droite">Utilisateurs connectés</th><th scope="col" className="droite">Visiteurs non connectés</th><th scope="col" className="droite">Nouveaux inscrits</th></tr></thead>
                <tbody>
                  {[...donnees.parJour].reverse().map((j) => (
                    <tr key={j.jour}>
                      <td>{new Date(j.jour + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                      <td className="droite chiffres">{nombre(j.actifs)}</td>
                      <td className="droite chiffres">{nombre(j.visiteurs)}</td>
                      <td className="droite chiffres">{nombre(j.nouveaux)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
        <div className="deux-colonnes">
          <div className="carte">
            <h2 className="titre-carte">Parcours de souscription</h2>
            <p className="aide">Sessions de l'application ayant atteint chaque étape ; le pourcentage compare à la première étape, « − » indique les abandons depuis l'étape précédente.</p>
            <ul className="barres entonnoir" aria-label="Entonnoir de souscription">
              {donnees.entonnoir.map((e, i) => {
                const perte = abandon(donnees.entonnoir[i - 1]?.sessions, e.sessions);
                return (
                  <li key={e.etape}><span>{ETAPES[e.etape] ?? e.etape}</span>
                    <span className="barre"><span style={{ width: `${(e.sessions / maxEtape) * 100}%` }} /></span>
                    <span className="chiffres">{nombre(e.sessions)} · {pourcent(e.sessions, premiere)}
                      {perte !== null && <span className="abandon" title="Sessions perdues depuis l'étape précédente"> · −{perte} %</span>}</span></li>
                );
              })}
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
      </>}
    </section>
  );
}
