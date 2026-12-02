import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Pagination } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement, useFiltres, type Filtres } from '../commun/useListe';
import { BadgeContrat } from '../contrats/ContratsListe';
import { montantFcfa } from '../tarifs/modeleRc';

type Fiche = components['schemas']['ClientFiche'];
const nomComplet = (c: { prenom?: string | null; nom?: string | null; telephone: string }) => `${c.prenom ?? ''} ${c.nom ?? ''}`.trim() || c.telephone;

/** Clients de l'application (BO-T9), plateforme seulement. */
export function ClientsListe() {
  const { api } = useSession();
  const { filtres, saisie, setSaisie, changer } = useFiltres('');
  // « SUPPRIME » n'existe que pour les clients : le type commun des filtres ne le connaît pas.
  const statut = (filtres.statut as Filtres['statut'] | 'SUPPRIME') || undefined;
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/clients', {
    params: { query: { q: filtres.q.length >= 2 ? filtres.q : undefined, statut, page: filtres.page, taille: 20 } },
  })).data, JSON.stringify(filtres));

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Clients</h1>
          {donnees && <p className="aide">{donnees.totalElements} client{donnees.totalElements > 1 ? 's' : ''} inscrit{donnees.totalElements > 1 ? 's' : ''} dans l'application</p>}
        </div>
      </div>
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un client</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Nom, prénom ou téléphone" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <div role="group" aria-label="Filtrer par statut" className="segments">
          {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Bloqués'], ['SUPPRIME', 'Supprimés']] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={filtres.statut === v} onClick={() => changer({ statut: v as Filtres['statut'], page: 0 })}>{l}</button>
          ))}
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Client</th><th scope="col">Téléphone</th><th scope="col">Inscrit le</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/clients/${c.id}`} className="lien-ligne">{nomComplet(c)}</Link></td>
                <td>{c.telephone}</td>
                <td>{dateCourte(c.inscritLe)}</td>
                <td><StatutClient statut={c.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun client ne correspond.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(page) => changer({ page })} />}
    </>
  );
}

export function ClientFiche() {
  const { id } = useParams();
  const { api } = useSession();
  const [client, setClient] = useState<Fiche | null>(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [contrats, setContrats] = useState<components['schemas']['Contrat'][]>([]);
  const [motif, setMotif] = useState('');
  const [blocage, setBlocage] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  useEffect(() => {
    api.client.GET('/clients/{id}', { params: { path: { id: id! } } }).then(({ data }) => { if (data) setClient(data); else setIntrouvable(true); });
    api.client.GET('/contrats', { params: { query: { client: id!, taille: 100 } } }).then(({ data }) => setContrats(data?.contenu ?? []));
  }, [api, id]);

  if (introuvable) return <><h1 className="titre-page">Client introuvable</h1><p className="aide"><Link to="/clients">Revenir à la liste</Link></p></>;
  if (!client) return <p className="aide" aria-busy="true">Chargement…</p>;

  async function bloquer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    if (motif.trim().length < 3) { setErreur('Indiquez le motif du blocage.'); return; }
    const { data, error } = await api.client.PUT('/clients/{id}/blocage', { params: { path: { id: id! } }, body: { motif: motif.trim() } });
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setClient(data!); setBlocage(false); setMotif('');
    setSucces('Client bloqué : il ne peut plus se connecter et ses sessions sont fermées.');
  }

  async function debloquer() {
    setErreur(null); setSucces(null);
    const { data, error } = await api.client.DELETE('/clients/{id}/blocage', { params: { path: { id: id! } } });
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setClient(data!);
    setSucces('Client débloqué.');
  }

  return (
    <>
      <Link to="/clients" className="retour"><Icone nom="retour" taille={18} />Clients</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{nomComplet(client)}</h1>
          <p className="aide"><StatutClient statut={client.statut} /> · inscrit le {dateCourte(client.inscritLe)}</p>
        </div>
        {client.statut === 'ACTIF' && !blocage && <button type="button" className="bouton danger" onClick={() => setBlocage(true)}>Bloquer ce client</button>}
        {client.statut === 'INACTIF' && <button type="button" className="bouton secondaire" onClick={() => void debloquer()}>Débloquer</button>}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Alerte type="succes">{succes}</Alerte>}
      {client.blocage && <Alerte>Bloqué le {dateCourte(client.blocage.le)}{client.blocage.par && ` par ${client.blocage.par}`} : {client.blocage.motif}</Alerte>}
      {blocage && (
        <form className="carte" onSubmit={bloquer} noValidate aria-label="Bloquer le client">
          <h2 className="titre-carte">Bloquer le client</h2>
          <p className="aide">Il ne pourra plus se connecter ; ses sessions ouvertes sont fermées. Ses contrats restent valides.</p>
          <Champ libelle="Motif" obligatoire large value={motif} onChange={(e) => setMotif(e.target.value)} />
          <div className="actions">
            <button type="button" className="bouton secondaire" onClick={() => setBlocage(false)}>Annuler</button>
            <button type="submit" className="bouton danger">Confirmer le blocage</button>
          </div>
        </form>
      )}
      <section className="carte">
        <h2 className="titre-carte">Identité</h2>
        <dl className="definitions en-grille">
          <dt>Téléphone</dt><dd>{client.telephone}</dd>
          <dt>Civilité</dt><dd>{client.civilite === 'MADAME' ? 'Madame' : client.civilite === 'MONSIEUR' ? 'Monsieur' : '—'}</dd>
          <dt>E-mail</dt><dd>{client.email ?? '—'}</dd>
          <dt>Type</dt><dd>{client.type === 'PROFESSIONNEL' ? 'Professionnel' : client.type === 'PARTICULIER' ? 'Particulier' : '—'}</dd>
          <dt>Sessions ouvertes</dt><dd>{client.sessionsOuvertes}</dd>
        </dl>
      </section>
      <section className="carte large" aria-labelledby="contrats-client">
        <h2 id="contrats-client" className="titre-carte">Contrats</h2>
        {contrats.length === 0 ? <p className="aide">Aucun contrat.</p> : (
          <ul className="liste-simple">
            {contrats.map((c) => (
              <li key={c.id}>
                <Link to={`/contrats/${c.id}`} className="lien-ligne code">{c.numero}</Link>
                <span className="aide">{c.compagnie.nom} · {c.vehicule.immatriculation} · {montantFcfa(c.totalPaye)}</span>
                <BadgeContrat statut={c.statut} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Actif, bloqué par le back office, ou supprimé par le client depuis l'application (contrats archivés). */
function StatutClient({ statut }: { statut: 'ACTIF' | 'INACTIF' | 'SUPPRIME' }) {
  if (statut === 'ACTIF') return <BadgeStatut statut="ACTIF" />;
  return <span className="badge annule">{statut === 'SUPPRIME' ? 'Compte supprimé' : 'Bloqué'}</span>;
}
