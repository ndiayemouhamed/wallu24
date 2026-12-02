import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { components } from '../api/schema';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { ACTIONS, CANAUX, heureDakar, jourDakar, RAISONS } from './outils';

type Connexion = components['schemas']['Connexion'];

const PERIODES = [['1', "Aujourd'hui"], ['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours']] as const;
const RESULTATS = [['', 'Toutes'], ['SUCCES', 'Réussies'], ['ECHEC', 'Refusées']] as const;

/** « Chrome · Windows », « Application · Android »… à partir de l'en-tête User-Agent. */
export function resumeNavigateur(ua?: string | null): string | null {
  if (!ua) return null;
  const systeme = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : null;
  const navigateur = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /okhttp|CFNetwork|Expo|Darwin/i.test(ua) ? 'Application' : null;
  const r = [navigateur, systeme].filter(Boolean).join(' · ');
  return r || ua.slice(0, 40);
}

const compte = (c: Connexion) => c.compte ? (c.compte.login ?? c.compte.telephone ?? '—') : '—';

/** Journal des connexions : qui, quand, d'où, avec quel appareil ; répartition par heure. */
export function Connexions() {
  const { api } = useSession();
  const [params, setParams] = useSearchParams();
  const periode = params.get('periode') ?? '7';
  const resultat = (params.get('resultat') ?? '') as '' | 'SUCCES' | 'ECHEC';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 0) || 0;
  const [saisie, setSaisie] = useState(q);

  const changer = (m: { periode?: string; resultat?: string; q?: string; page?: number }) => {
    const s = { periode, resultat, q, page: 0, ...m };
    const p = new URLSearchParams();
    if (s.periode !== '7') p.set('periode', s.periode);
    if (s.resultat) p.set('resultat', s.resultat);
    if (s.q) p.set('q', s.q);
    if (s.page) p.set('page', String(s.page));
    setParams(p, { replace: true });
  };
  useEffect(() => {
    const t = setTimeout(() => { if (saisie.trim() !== q) changer({ q: saisie.trim() }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saisie]);

  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/statistiques/connexions', {
    params: { query: { du: jourDakar(-(Number(periode) - 1)), au: jourDakar(), resultat: resultat || undefined,
      q: q.length >= 2 ? q : undefined, page, taille: 50 } },
  })).data, JSON.stringify([periode, resultat, q, page]));

  const s = donnees?.synthese;
  const maxHeure = Math.max(1, ...(s?.parHeure.map((h) => h.reussies + h.echouees) ?? [0]));
  return (
    <>
      <div className="entete-page">
        <div>
          <p className="aide">Activité · Sécurité</p>
          <h1 className="titre-page">Journal des connexions</h1>
        </div>
        <div role="group" aria-label="Période" className="segments">
          {PERIODES.map(([v, l]) => <button key={v} type="button" aria-pressed={periode === v} onClick={() => changer({ periode: v })}>{l}</button>)}
        </div>
      </div>
      {s && <>
        <dl className="compteurs">
          <div><dt>Connexions réussies</dt><dd className="clos">{s.reussies.toLocaleString('fr-FR')}</dd></div>
          <div><dt>Connexions refusées</dt><dd className="a-traiter">{s.echouees.toLocaleString('fr-FR')}</dd></div>
          <div><dt>Comptes bloqués</dt><dd>{s.blocages}</dd></div>
          <div><dt>Comptes connectés</dt><dd>{s.comptes.toLocaleString('fr-FR')}</dd></div>
        </dl>
        <section className="carte large" aria-labelledby="titre-heures">
          <h2 id="titre-heures" className="titre-carte">Connexions par heure (heure de Dakar)</h2>
          <ol className="histogramme" aria-label="Connexions par heure">
            {s.parHeure.map((h) => (
              <li key={h.heure} title={`${h.heure} h : ${h.reussies} réussie(s), ${h.echouees} refusée(s)`}>
                <span className="colonne-barre">
                  <span className="refusees" style={{ height: `${(h.echouees / maxHeure) * 100}%` }} />
                  <span className="reussies" style={{ height: `${(h.reussies / maxHeure) * 100}%` }} />
                </span>
                <small>{h.heure % 3 === 0 ? `${h.heure} h` : ''}</small>
              </li>
            ))}
          </ol>
          <p className="legende"><span className="point-legende reussies" />Réussies <span className="point-legende refusees" />Refusées</p>
        </section>
      </>}
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher une connexion</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Login, téléphone ou adresse IP" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par résultat" className="segments">
          {RESULTATS.map(([v, l]) => <button key={v} type="button" aria-pressed={resultat === v} onClick={() => changer({ resultat: v })}>{l}</button>)}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr>
            <th scope="col">Date et heure</th><th scope="col">Compte</th><th scope="col">Événement</th>
            <th scope="col">Canal</th><th scope="col">Appareil</th><th scope="col">Adresse IP</th>
          </tr></thead>
          <tbody>
            {donnees?.contenu.map((c, i) => (
              <tr key={`${c.le}-${i}`}>
                <td className="chiffres">{heureDakar(c.le)}</td>
                <td><span className="double">{compte(c)}<small>{c.compte ? (c.compte.client ? 'Client' : 'Back office') : 'Compte inconnu'}</small></span></td>
                <td>
                  <span className={`badge ${c.resultat === 'SUCCES' ? 'actif' : 'a-traiter'}`}>{ACTIONS[c.action] ?? c.action}{c.resultat === 'ECHEC' && c.action === 'IAM.CONNEXION' ? ' refusée' : ''}</span>
                  {c.raison && <small className="aide bloc">{RAISONS[c.raison] ?? c.raison}</small>}
                </td>
                <td>{c.canal ? (CANAUX[c.canal] ?? c.canal) : '—'}</td>
                <td><span className="double">{c.appareil ?? '—'}<small title={c.navigateur ?? undefined}>{resumeNavigateur(c.navigateur) ?? ''}</small></span></td>
                <td className="code">{c.adresseIp ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucune connexion sur cette période.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(p) => changer({ page: p })} />}
    </>
  );
}
