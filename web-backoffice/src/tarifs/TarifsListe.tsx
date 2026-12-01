import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';

type Resume = components['schemas']['VersionTarifResume'];

export const LIBELLES_STATUT: Record<Resume['statut'], string> = { BROUILLON: 'Brouillon', PUBLIEE: 'Publiée', ARCHIVEE: 'Archivée' };

export function BadgeVersion({ statut }: { statut: Resume['statut'] }) {
  return <span className={statut === 'PUBLIEE' ? 'badge actif' : statut === 'BROUILLON' ? 'badge brouillon' : 'badge inactif'}>{LIBELLES_STATUT[statut]}</span>;
}

/** Tarifs des compagnies (BO-T3) : version publiée et brouillon en cours. */
export function TarifsListe() {
  const { api } = useSession();
  const { donnees, chargement } = useChargement(async () => {
    const [tarifs, compagnies] = await Promise.all([api.client.GET('/tarifs/compagnies'), api.client.GET('/catalogue/compagnies')]);
    const noms = new Map((compagnies.data ?? []).map((c) => [c.code, c.nom]));
    const codes = new Set([...(tarifs.data ?? []).map((t) => t.compagnie), ...noms.keys()]);
    return [...codes].map((code) => ({ code, nom: noms.get(code) ?? code, tarif: tarifs.data?.find((t) => t.compagnie === code) }))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, 'tarifs');

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Tarifs</h1>
          <p className="aide">Barème RC, autres garanties, taxes et frais de chaque compagnie. Chaque modification passe par un brouillon contrôlé avant publication.</p>
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Compagnie</th><th scope="col">Version publiée</th><th scope="col">Publiée le</th><th scope="col">Brouillon</th></tr></thead>
          <tbody>
            {donnees?.map((c) => (
              <tr key={c.code}>
                <td><Link to={`/tarifs/${c.code}`} className="lien-ligne">{c.nom}</Link></td>
                <td className="chiffres">{c.tarif?.numeroPublie ? `n° ${c.tarif.numeroPublie}` : 'Aucune'}</td>
                <td>{c.tarif?.publieLe ? dateCourte(c.tarif.publieLe) : '—'}</td>
                <td>{c.tarif?.brouillonId ? <Link to={`/tarifs/versions/${c.tarif.brouillonId}`}>En cours</Link> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Historique des versions d'une compagnie, ouverture d'un brouillon (BO-T5). */
export function TarifsCompagnie() {
  const { code } = useParams();
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const [versions, setVersions] = useState<Resume[] | null>(null);
  const [nom, setNom] = useState(code!);
  const [erreur, setErreur] = useState<string | null>(null);
  const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);

  useEffect(() => {
    api.client.GET('/tarifs/compagnies/{code}/versions', { params: { path: { code: code! } } }).then(({ data }) => setVersions(data ?? []));
    api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: code! } } }).then(({ data }) => { if (data) setNom(data.nom); });
  }, [api, code]);

  const brouillon = versions?.find((v) => v.statut === 'BROUILLON');

  async function ouvrir(depuis?: string) {
    setErreur(null);
    const { data, error } = await api.client.POST('/tarifs/compagnies/{code}/versions', {
      params: { path: { code: code! } }, body: depuis ? { depuis, commentaire: null } : {},
    });
    if (error) { setErreur((error as Probleme).detail ?? messageErreur(error as Probleme)); return; }
    navigate(`/tarifs/versions/${data!.id}`);
  }

  return (
    <>
      <Link to="/tarifs" className="retour"><Icone nom="retour" taille={18} />Tarifs</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Tarifs · {nom}</h1>
          <p className="aide">Historique des versions. Reprendre une ancienne version en crée une nouvelle, à contrôler puis publier.</p>
        </div>
        {modifiable && !brouillon && <button type="button" className="bouton principal" onClick={() => void ouvrir()}><Icone nom="plus" />Nouvelle version</button>}
        {brouillon && <Link to={`/tarifs/versions/${brouillon.id}`} className="bouton principal">Reprendre le brouillon</Link>}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="tableau-cadre" aria-busy={!versions}>
        <table className="tableau">
          <thead><tr><th scope="col">Version</th><th scope="col">Statut</th><th scope="col">Auteur</th><th scope="col">Publiée le</th><th scope="col">Changements</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
          <tbody>
            {versions?.map((v) => (
              <tr key={v.id}>
                <td><Link to={`/tarifs/versions/${v.id}`} className="lien-ligne">n° {v.numero}</Link>{v.commentaire && <small className="aide"> · {v.commentaire}</small>}</td>
                <td><BadgeVersion statut={v.statut} /></td>
                <td>{v.publiePar ?? v.creePar ?? '—'}</td>
                <td>{v.publieLe ? dateCourte(v.publieLe) : '—'}</td>
                <td>{v.differences ? `RC ${v.differences.rc} · règles ${v.differences.regles} · frais ${v.differences.frais}` : '—'}</td>
                <td>{modifiable && !brouillon && v.statut === 'ARCHIVEE' && (
                  <button type="button" className="bouton secondaire petit" onClick={() => void ouvrir(v.id)}>Repartir de cette version</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {versions && versions.length === 0 && <p className="vide">Aucune version : ouvrez-en une pour saisir les tarifs de cette compagnie.</p>}
      </div>
    </>
  );
}
