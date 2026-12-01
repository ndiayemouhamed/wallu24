import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Pagination } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { horodatage } from '../sinistres/outils';
import { fcfa, moisRecents, MOYENS, nomAssure, STATUTS, telecharger, type StatutContrat } from './outils';

const FILTRES: [StatutContrat | '', string][] = [['', 'Tous'], ['ACTIF', 'Actifs'], ['EN_ATTENTE_PAIEMENT', 'En attente'], ['EXPIRE', 'Expirés'], ['ANNULE', 'Annulés']];

export function BadgeContrat({ statut }: { statut: StatutContrat }) {
  return <span className={`badge ${STATUTS[statut].classe}`}>{STATUTS[statut].libelle}</span>;
}

/** Activité › Contrats (maquette « BO · Contrats ») : période, chiffres, recherche, statut, export. */
export function ContratsListe() {
  const { api } = useSession();
  const [params, setParams] = useSearchParams();
  const mois = moisRecents();
  const periode = params.get('periode') ?? mois[0].valeur;
  const statut = (params.get('statut') ?? '') as StatutContrat | '';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 0) || 0;
  const [saisie, setSaisie] = useState(q);
  const [export_, setExport] = useState<'' | 'encours' | 'erreur'>('');
  const choisi = mois.find((m) => m.valeur === periode);
  const filtres = { statut: statut || undefined, q: q.length >= 2 ? q : undefined, du: choisi?.du, au: choisi?.au };

  const changer = (m: { periode?: string; statut?: string; q?: string; page?: number }) => {
    const s = { periode, statut, q, page: 0, ...m };
    const p = new URLSearchParams();
    if (s.periode !== mois[0].valeur) p.set('periode', s.periode);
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
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/contrats', {
    params: { query: { ...filtres, page, taille: 20 } },
  })).data, JSON.stringify([periode, statut, q, page]));

  async function exporter() {
    setExport('encours');
    const { data } = await api.client.GET('/contrats/export', { params: { query: filtres }, parseAs: 'blob' });
    if (!data) { setExport('erreur'); return; }
    telecharger(data as Blob, `contrats-${periode === 'tout' ? 'tous' : periode}.csv`);
    setExport('');
  }

  const s = donnees?.synthese;
  return (
    <>
      <div className="entete-page">
        <div>
          <p className="aide">Activité · Souscriptions</p>
          <h1 className="titre-page">Contrats</h1>
        </div>
        <div className="actions-entete">
          <label>
            <span className="visuellement-cache">Période</span>
            <select className="selecteur" value={periode} onChange={(e) => changer({ periode: e.target.value })}>
              {mois.map((m) => <option key={m.valeur} value={m.valeur}>{m.libelle}</option>)}
              <option value="tout">Toutes les périodes</option>
            </select>
          </label>
          <button type="button" className="bouton secondaire" onClick={exporter} disabled={export_ === 'encours'}>
            {export_ === 'encours' ? 'Export…' : 'Exporter'}
          </button>
        </div>
      </div>
      {export_ === 'erreur' && <Alerte>L'export n'a pas abouti. Réessayez.</Alerte>}
      {s && (
        <dl className="compteurs">
          <div><dt>Contrats actifs souscrits</dt><dd>{s.actifs}</dd></div>
          <div><dt>Primes TTC encaissées</dt><dd>{fcfa(s.primesTtc)}</dd></div>
          <div><dt>Frais d'opération</dt><dd>{fcfa(s.fraisOperation)}</dd></div>
          <div><dt>Paiements en attente</dt><dd className="a-traiter">{s.enAttentePaiement}</dd></div>
        </dl>
      )}
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un contrat</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="N° de contrat ou immatriculation" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {FILTRES.map(([v, l]) => <button key={v} type="button" aria-pressed={statut === v} onClick={() => changer({ statut: v })}>{l}</button>)}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr>
            <th scope="col">Contrat</th><th scope="col">Assuré</th><th scope="col">Produit</th><th scope="col">Vendu par</th>
            <th scope="col" className="droite">Prime TTC</th><th scope="col" className="droite">Frais</th><th scope="col">Paiement</th><th scope="col">Statut</th>
          </tr></thead>
          <tbody>
            {donnees?.contenu.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/contrats/${c.id}`} className="lien-ligne"><span className="double"><span className="code">{c.numero}</span><small>{horodatage(c.creeLe)}</small></span></Link></td>
                <td><span className="double">{nomAssure(c)}<small className="code">{c.vehicule.immatriculation}</small></span></td>
                <td>{c.compagnie.nom}</td>
                <td>{c.reseau ? <span className="double">{c.reseau.nom}<small>{c.reseau.code}</small></span> : 'Application mobile'}</td>
                <td className="droite chiffres">{fcfa(c.primeTtc)}</td>
                <td className="droite chiffres">{fcfa(c.fraisOperation)}</td>
                <td>{c.paiement ? MOYENS[c.paiement.moyen] : '—'}</td>
                <td><BadgeContrat statut={c.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun contrat ne correspond à cette recherche.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(p) => changer({ page: p })} />}
    </>
  );
}
