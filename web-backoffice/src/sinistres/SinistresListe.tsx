import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Icone } from '../cadre/icones';
import { Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { useSession } from '../auth/SessionContexte';
import { horodatage, jour, nomAssure, STATUTS, TYPES, type StatutSinistre } from './outils';

const FILTRES: [StatutSinistre | '', string][] = [['', 'Tous'], ['ENVOYEE', 'À traiter'], ['EN_COURS', 'En cours'], ['CLOS', 'Clos']];

export function BadgeSinistre({ statut }: { statut: StatutSinistre }) {
  return <span className={`badge ${STATUTS[statut].classe}`}>{STATUTS[statut].libelle}</span>;
}

/** Activité › Sinistres (maquette « BO · Sinistres ») : compteurs, recherche, filtre par statut. */
export function SinistresListe() {
  const { api } = useSession();
  const [params, setParams] = useSearchParams();
  const statut = (params.get('statut') ?? '') as StatutSinistre | '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 0) || 0;
  const [saisie, setSaisie] = useState(q);
  const changer = (m: { statut?: string; q?: string; page?: number }) => {
    const s = { statut, q, page: 0, ...m };
    const p = new URLSearchParams();
    if (s.statut) p.set('statut', s.statut);
    if (s.q) p.set('q', s.q);
    if (s.page) p.set('page', String(s.page));
    setParams(p, { replace: true });
  };
  useEffect(() => {
    const t = setTimeout(() => { if (saisie.trim() !== q) changer({ q: saisie.trim() }); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saisie]);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/sinistres', {
    params: { query: { statut: statut || undefined, q: q.length >= 2 ? q : undefined, page, taille: 20 } },
  })).data, JSON.stringify([statut, q, page]));

  return (
    <>
      <div className="entete-page">
        <div>
          <p className="aide">Activité · Souscriptions</p>
          <h1 className="titre-page">Sinistres</h1>
        </div>
      </div>
      {donnees && (
        <dl className="compteurs">
          <div><dt>À traiter</dt><dd className="a-traiter">{donnees.compteurs.envoyees}</dd></div>
          <div><dt>En cours</dt><dd className="en-cours">{donnees.compteurs.enCours}</dd></div>
          <div><dt>Clos</dt><dd className="clos">{donnees.compteurs.clos}</dd></div>
        </dl>
      )}
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un sinistre</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="N° de sinistre ou immatriculation" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {FILTRES.map(([v, l]) => <button key={v} type="button" aria-pressed={statut === v} onClick={() => changer({ statut: v })}>{l}</button>)}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Sinistre</th><th scope="col">Assuré</th><th scope="col">Véhicule</th><th scope="col">Type et date</th><th scope="col">Lieu</th><th scope="col" className="droite">Photos</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((s) => (
              <tr key={s.id}>
                <td><Link to={`/sinistres/${s.id}`} className="lien-ligne"><span className="double"><span className="code">{s.numero}</span><small>Déclaré le {horodatage(s.declareLe)}</small></span></Link></td>
                <td><span className="double">{nomAssure(s)}<small>{s.assure.telephone}</small></span></td>
                <td><span className="double"><span className="code">{s.contrat.immatriculation}</span><small>{s.contrat.compagnie.nom}</small></span></td>
                <td><span className="double">{TYPES[s.type]}<small>{jour(s.date)} · {s.heure}</small></span></td>
                <td>{s.lieu}</td>
                <td className="droite chiffres">{s.photos.length}</td>
                <td><BadgeSinistre statut={s.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun sinistre ne correspond à cette recherche.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(p) => changer({ page: p })} />}
    </>
  );
}
