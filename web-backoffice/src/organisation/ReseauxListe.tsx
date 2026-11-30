import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { components } from '../api/schema';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { BadgeStatut, Pagination } from '../commun/composants';
import { useChargement, useFiltres } from '../commun/useListe';

type OperateurCourt = Pick<components['schemas']['Operateur'], 'id' | 'nom'>;

export const taux = (t: number) => `${t.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;

/** Les opérateurs visibles (100 au plus : sélecteurs et libellés). */
export function useOperateurs(): OperateurCourt[] {
  const { api } = useSession();
  const [liste, setListe] = useState<OperateurCourt[]>([]);
  useEffect(() => {
    api.client.GET('/operateurs', { params: { query: { taille: 100, tri: 'nom,asc' } } })
      .then(({ data }) => setListe(data?.contenu.map(({ id, nom }) => ({ id, nom })) ?? []));
  }, [api]);
  return liste;
}

export function ReseauxListe() {
  const { api, etat } = useSession();
  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const plateforme = !!moi && estPlateforme(moi);
  const peutCreer = !!moi && (plateforme || (!!moi.operateurId && moi.permissions.includes('37mc')));
  const operateurs = useOperateurs();
  const nomOperateur = (id: string) => operateurs.find((o) => o.id === id)?.nom ?? '';
  const { filtres, q, saisie, setSaisie, changer } = useFiltres();
  const cle = JSON.stringify([q, filtres.statut, filtres.tri, filtres.page, filtres.operateurId]);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/reseaux', {
    params: { query: { q, statut: filtres.statut || undefined, tri: filtres.tri as 'nom,asc', page: filtres.page, taille: 20, operateurId: filtres.operateurId || undefined } },
  })).data, cle);

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Réseaux</h1>
          <p className="aide">Les points de vente et agents rattachés à chaque opérateur.</p>
        </div>
        {peutCreer && <Link to="/reseaux/nouveau" className="bouton principal"><Icone nom="plus" />Nouveau réseau</Link>}
      </div>
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un réseau</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Rechercher par nom, code ou ville" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        {plateforme && (
          <label className="tri">Opérateur
            <select value={filtres.operateurId} onChange={(e) => changer({ operateurId: e.target.value })}>
              <option value="">Tous</option>
              {operateurs.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
            </select>
          </label>
        )}
        <label className="tri">Statut
          <select value={filtres.statut} onChange={(e) => changer({ statut: e.target.value as 'ACTIF' })}>
            <option value="">Tous</option><option value="ACTIF">Actif</option><option value="INACTIF">Inactif</option>
          </select>
        </label>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Réseau</th><th scope="col">Opérateur</th><th scope="col">Ville</th><th scope="col" className="droite">Rémunération</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((r) => (
              <tr key={r.id}>
                <td><Link to={`/reseaux/${r.id}`} className="lien-ligne"><span className="double">{r.nom}<small className="code">{r.code}</small></span></Link></td>
                <td>{nomOperateur(r.operateurId)}</td>
                <td>{r.ville}</td>
                <td className="droite chiffres">{taux(r.tauxRemuneration)}</td>
                <td><BadgeStatut statut={r.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun réseau ne correspond à cette recherche.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(page) => changer({ page })} />}
    </>
  );
}
