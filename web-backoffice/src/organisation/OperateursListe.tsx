import { Link } from 'react-router-dom';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { BadgeStatut, Initiales, Pagination } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement, useFiltres } from '../commun/useListe';

const TRIS: [string, string][] = [['nom,asc', 'Nom (A → Z)'], ['nom,desc', 'Nom (Z → A)'], ['code,asc', 'Code'], ['creeLe,desc', 'Plus récents']];

export function OperateursListe() {
  const { api, etat } = useSession();
  const { filtres, q, saisie, setSaisie, changer } = useFiltres();
  const cle = JSON.stringify([q, filtres.statut, filtres.tri, filtres.page]);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/operateurs', {
    params: { query: { q, statut: filtres.statut || undefined, tri: filtres.tri as 'nom,asc', page: filtres.page, taille: 20 } },
  })).data, cle);
  const plateforme = etat.statut === 'connecte' && estPlateforme(etat.moi);

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Opérateurs</h1>
          {donnees && <p className="aide">{donnees.totalElements} opérateur{donnees.totalElements > 1 ? 's' : ''}</p>}
        </div>
        {plateforme && <Link to="/operateurs/nouveau" className="bouton principal"><Icone nom="plus" />Nouvel opérateur</Link>}
      </div>
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un opérateur</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Rechercher par nom, code ou ville" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={filtres.statut === v} onClick={() => changer({ statut: v })}>{l}</button>
          ))}
        </div>
        <label className="tri">Trier par
          <select value={filtres.tri} onChange={(e) => changer({ tri: e.target.value })}>
            {TRIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Opérateur</th><th scope="col">Code</th><th scope="col">Ville</th><th scope="col">Contact principal</th><th scope="col">Créé le</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((o) => (
              <tr key={o.id}>
                <td><Link to={`/operateurs/${o.id}`} className="lien-ligne"><Initiales nom={o.nom} />{o.nom}</Link></td>
                <td className="code">{o.code}</td>
                <td>{o.ville}</td>
                <td><span className="double">{o.contactPrenom} {o.contactNom}<small>{o.contactTelephone}</small></span></td>
                <td>{'creeLe' in o ? dateCourte(o.creeLe) : ''}</td>
                <td><BadgeStatut statut={o.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun opérateur ne correspond à cette recherche.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(page) => changer({ page })} />}
    </>
  );
}
