import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { BadgeStatut, Initiales } from '../commun/composants';
import { useChargement } from '../commun/useListe';

/** Compagnies d'assurance (BO-T2) : toutes, actives ou non ; filtre et recherche locaux (liste courte). */
export function CompagniesListe() {
  const { api, etat } = useSession();
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/catalogue/compagnies')).data, 'compagnies');
  const [q, setQ] = useState('');
  const [statut, setStatut] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const creation = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.compagnies);
  const texte = q.trim().toLowerCase();
  const liste = (donnees ?? []).filter((c) => (!statut || (statut === 'ACTIF') === c.actif)
    && (!texte || c.nom.toLowerCase().includes(texte) || c.code.toLowerCase().includes(texte)));

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Compagnies d'assurance</h1>
          {donnees && <p className="aide">{donnees.length} compagnie{donnees.length > 1 ? 's' : ''}</p>}
        </div>
        {creation && <Link to="/compagnies/nouvelle" className="bouton principal"><Icone nom="plus" />Nouvelle compagnie</Link>}
      </div>
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher une compagnie</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Rechercher par nom ou code" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {([['', 'Toutes'], ['ACTIF', 'Actives'], ['INACTIF', 'Inactives']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={statut === v} onClick={() => setStatut(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Compagnie</th><th scope="col">Code</th><th scope="col">Téléphone</th><th scope="col" className="droite">Produits actifs</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {liste.map((c) => (
              <tr key={c.code}>
                <td><Link to={`/compagnies/${c.code}`} className="lien-ligne"><Initiales nom={c.nom} />{c.nom}</Link></td>
                <td className="code">{c.code}</td>
                <td>{c.telephone ?? '—'}</td>
                <td className="droite chiffres">{c.nombreProduitsActifs}</td>
                <td><BadgeStatut statut={c.actif ? 'ACTIF' : 'INACTIF'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && liste.length === 0 && <p className="vide">Aucune compagnie ne correspond à cette recherche.</p>}
      </div>
    </>
  );
}
