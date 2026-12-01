import { useState } from 'react';
import type { components } from '../api/schema';
import { messageErreur } from '../api/erreurs';
import type { Probleme } from '../api/client';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut } from '../commun/composants';
import { useChargement } from '../commun/useListe';

type Pays = components['schemas']['Pays'];

/**
 * Onglet « Pays » : les pays proposés dans la liste déroulante de création des opérateurs
 * et des réseaux. Seul l'administrateur plateforme active ou désactive un pays.
 */
export function PaysListe() {
  const { api, etat } = useSession();
  const { donnees } = useChargement(async () => (await api.client.GET('/pays')).data, 'pays');
  const [modifies, setModifies] = useState<Record<string, boolean>>({});
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [statut, setStatut] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const modifiable = etat.statut === 'connecte' && estPlateforme(etat.moi);

  const tous: Pays[] = (donnees ?? []).map((p) => ({ ...p, actif: modifies[p.code] ?? p.actif }));
  const texte = q.trim().toLowerCase();
  const liste = tous.filter((p) => (!statut || (statut === 'ACTIF') === p.actif)
    && (!texte || p.libelle.toLowerCase().includes(texte) || p.code.toLowerCase().includes(texte)));
  const nbActifs = tous.filter((p) => p.actif).length;

  async function basculer(p: Pays) {
    setErreur(null);
    setEnCours(p.code);
    const rep = await api.client.PUT('/pays/{code}', { params: { path: { code: p.code } }, body: { actif: !p.actif } });
    setEnCours(null);
    if (rep.error) { setErreur(messageErreur(rep.error as Probleme)); return; }
    setModifies({ ...modifies, [p.code]: rep.data!.actif });
  }

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Pays</h1>
          <p className="aide">
            Les pays actifs sont proposés à la création d'un opérateur ou d'un réseau.
            {donnees && ` ${nbActifs} actif${nbActifs > 1 ? 's' : ''} sur ${tous.length}.`}
          </p>
        </div>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un pays</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Rechercher par nom ou code" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={statut === v} onClick={() => setStatut(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={!donnees}>
        <table className="tableau">
          <thead><tr><th scope="col">Pays</th><th scope="col">Code</th><th scope="col">Statut</th>{modifiable && <th scope="col">Proposé</th>}</tr></thead>
          <tbody>
            {liste.map((p) => (
              <tr key={p.code}>
                <td>{p.libelle}</td>
                <td className="code">{p.code}</td>
                <td><BadgeStatut statut={p.actif ? 'ACTIF' : 'INACTIF'} /></td>
                {modifiable && (
                  <td>
                    <label>
                      <input type="checkbox" checked={p.actif} disabled={enCours === p.code} onChange={() => basculer(p)} />
                      <span className="visuellement-cache">Proposer {p.libelle}</span>
                    </label>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && liste.length === 0 && <p className="vide">Aucun pays ne correspond à cette recherche.</p>}
      </div>
    </>
  );
}
