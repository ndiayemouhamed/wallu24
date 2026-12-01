import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
import { BadgeSinistre } from './SinistresListe';
import { CONSTATS, horodatage, jour, nomAssure, TYPES, zones, type Sinistre, type StatutSinistre } from './outils';

/** Fiche d'un sinistre (maquette « BO · Fiche sinistre ») : déclaration, photos, contrat et suivi. */
export function SinistreFiche() {
  const { id } = useParams();
  const { api } = useSession();
  const [sinistre, setSinistre] = useState<Sinistre | null>(null);
  const [introuvable, setIntrouvable] = useState(false);

  useEffect(() => {
    api.client.GET('/sinistres/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
      if (data) setSinistre(data); else setIntrouvable(true);
    });
  }, [api, id]);

  if (introuvable) return <><h1 className="titre-page">Sinistre introuvable</h1><p className="aide"><Link to="/sinistres">Revenir à la liste</Link></p></>;
  if (!sinistre) return <p className="aide" aria-busy="true">Chargement…</p>;
  const s = sinistre;
  const tiers = s.tiers ? [s.tiers.immatriculation, s.tiers.assureur, s.tiers.conducteur, s.tiers.telephone].filter(Boolean).join(' · ') : 'Non';

  return (
    <>
      <Link to="/sinistres" className="retour"><Icone nom="retour" taille={18} />Sinistres</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page titre-sinistre"><span className="code">{s.numero}</span><BadgeSinistre statut={s.statut} /></h1>
          <p className="aide">Déclaré dans l'application le {horodatage(s.declareLe)}</p>
        </div>
      </div>
      <div className="colonnes">
        <div className="colonne">
          <Carte titre="Ce qui s'est passé">
            <Definitions lignes={[['Type', TYPES[s.type]], ['Quand', `${jour(s.date)} à ${s.heure}`], ['Où', s.position ? <>{s.lieu} · <a href={`https://www.openstreetmap.org/?mlat=${s.position.latitude}&mlon=${s.position.longitude}#map=17/${s.position.latitude}/${s.position.longitude}`} target="_blank" rel="noreferrer">Voir sur la carte</a></> : s.lieu], ...(s.circonstances ? [['En quelques mots', s.circonstances] as [string, string]] : [])]} />
          </Carte>
          <Carte titre="Les personnes">
            <Definitions lignes={[
              ['Assuré', <>{nomAssure(s)} · <a href={`tel:${s.assure.telephone}`}>{s.assure.telephone}</a></>],
              ['Conducteur', s.conducteur ? [s.conducteur.nom, s.conducteur.telephone, s.conducteur.numeroPermis && `permis ${s.conducteur.numeroPermis}`].filter(Boolean).join(' · ') : "L'assuré"],
              ['Autre véhicule', tiers], ['Blessés', s.blesses ? 'Oui' : 'Non'], ['Constat', CONSTATS[s.constat]],
              ['Témoin', s.temoins.length ? s.temoins.map((t) => [t.nom, t.telephone].filter(Boolean).join(' · ')).join(' ; ') : 'Aucun'],
            ]} />
          </Carte>
          <Carte titre="Dégâts">
            <Definitions lignes={[['Endroits', zones(s.zones)]]} />
            {s.photos.length ? <div className="photos">{s.photos.map((p, i) => <Photo key={p.id} sinistre={s.id} photo={p.id} numero={i + 1} />)}</div>
              : <p className="aide">Aucune photo envoyée.</p>}
          </Carte>
        </div>
        <div className="colonne">
          <Carte titre="Contrat">
            <Definitions lignes={[['Numéro', <span className="code">{s.contrat.numero}</span>], ['Compagnie', s.contrat.compagnie.nom], ['Véhicule', <span className="code">{s.contrat.immatriculation}</span>]]} />
          </Carte>
          <Suivi sinistre={s} surMaj={setSinistre} />
        </div>
      </div>
    </>
  );
}

function Carte({ titre, children }: { titre: string; children: ReactNode }) {
  return <section className="carte"><h2 className="titre-carte">{titre}</h2>{children}</section>;
}

function Definitions({ lignes }: { lignes: [string, ReactNode][] }) {
  return <dl className="definitions">{lignes.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
}

/** Les photos demandent le jeton : elles passent par un blob. */
function Photo({ sinistre, photo, numero }: { sinistre: string; photo: string; numero: number }) {
  const { api } = useSession();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let lien: string | null = null;
    api.client.GET('/sinistres/{id}/photos/{photo}', { params: { path: { id: sinistre, photo } }, parseAs: 'blob' }).then(({ data }) => {
      if (data) { lien = URL.createObjectURL(data as Blob); setUrl(lien); }
    });
    return () => { if (lien) URL.revokeObjectURL(lien); };
  }, [api, sinistre, photo]);
  return url
    ? <a href={url} target="_blank" rel="noreferrer" className="photo" aria-label={`Photo ${numero} en grand`}><img src={url} alt={`Photo ${numero} du sinistre`} /></a>
    : <span className="photo" aria-label={`Photo ${numero}, chargement`} />;
}

function Suivi({ sinistre, surMaj }: { sinistre: Sinistre; surMaj: (s: Sinistre) => void }) {
  const { api } = useSession();
  const [statut, setStatut] = useState<Exclude<StatutSinistre, 'ENVOYEE'>>('EN_COURS');
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur(null); setSucces(null); setErreurs({});
    if (statut === sinistre.statut && !message.trim()) { setErreurs({ message: 'Écrivez un message ou changez le statut.' }); return; }
    setEnvoi(true);
    const { data, error } = await api.client.POST('/sinistres/{id}/suivi', { params: { path: { id: sinistre.id } }, body: { statut, message: message.trim() || null } });
    setEnvoi(false);
    if (error) { const p = error as Probleme; setErreurs(erreursParChamp(p)); setErreur(messageErreur(p)); return; }
    surMaj(data!);
    setMessage('');
    setSucces(data!.statut === 'CLOS' ? 'Sinistre clos. Le client voit le message dans l\'application.' : 'Suivi enregistré. Le client le voit dans l\'application.');
  }

  return (
    <section className="carte" aria-labelledby="titre-suivi">
      <h2 id="titre-suivi" className="titre-carte">Suivi</h2>
      <ol className="historique">
        <li><span className="puce declaree" aria-hidden="true" /><span className="double">Déclaré par le client<small>{horodatage(sinistre.declareLe)}</small></span></li>
        {sinistre.suivi.map((e, i) => (
          <li key={i}>
            <span className={`puce ${e.statut === 'CLOS' ? 'close' : ''}`} aria-hidden="true" />
            <span className="double">{e.statut === 'CLOS' ? `Clos par ${e.auteur}` : i === 0 || sinistre.suivi[i - 1].statut !== 'EN_COURS' ? `Pris en charge par ${e.auteur}` : `Message de ${e.auteur}`}<small>{horodatage(e.le)}</small>
              {e.message && <span className="message-client">Message au client : {e.message}</span>}</span>
          </li>
        ))}
      </ol>
      {succes && <Alerte type="succes">{succes}</Alerte>}
      {sinistre.statut === 'CLOS' ? <p className="aide">Ce sinistre est clos : il ne change plus.</p> : (
        <form onSubmit={enregistrer} noValidate className="formulaire-suivi">
          {erreur && <Alerte>{erreur}</Alerte>}
          <fieldset>
            <legend>Nouveau statut</legend>
            <div className="choix-statut">
              {([['EN_COURS', 'En cours'], ['CLOS', 'Clos']] as const).map(([v, l]) => (
                <label key={v} className={statut === v ? 'choisi' : ''}><input type="radio" name="statut" value={v} checked={statut === v} onChange={() => setStatut(v)} />{l}</label>
              ))}
            </div>
          </fieldset>
          <div className="champ">
            <label htmlFor="message-client">Message au client</label>
            <span className="aide-champ" id="aide-message">Visible dans l'application, sous la déclaration</span>
            <textarea id="message-client" aria-describedby="aide-message" rows={3} maxLength={500} value={message}
              className={erreurs.message ? 'invalide' : undefined} onChange={(e) => { setMessage(e.target.value); setErreurs({}); }} />
            {erreurs.message && <span className="erreur-champ" role="alert">{erreurs.message}</span>}
          </div>
          <button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer le suivi'}</button>
        </form>
      )}
    </section>
  );
}
