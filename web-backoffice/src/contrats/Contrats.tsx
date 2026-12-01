import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Moi, Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Pagination } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement, useFiltres } from '../commun/useListe';
import { PIECES } from '../parametres/ParametresSouscription';
import { montantFcfa } from '../tarifs/modeleRc';

type Contrat = components['schemas']['Contrat'];
type Statut = components['schemas']['StatutContrat'];
type PaiementSuivi = components['schemas']['PaiementSuivi'];

export const LIBELLES_STATUT: Record<Statut, string> = { EN_ATTENTE_PAIEMENT: 'En attente de paiement', ACTIF: 'Actif', EXPIRE: 'Expiré', ANNULE: 'Annulé' };
const CLASSES_STATUT: Record<Statut, string> = { EN_ATTENTE_PAIEMENT: 'badge brouillon', ACTIF: 'badge actif', EXPIRE: 'badge inactif', ANNULE: 'badge annule' };
export const LIBELLES_PAIEMENT: Record<string, string> = { EN_ATTENTE_CONFIRMATION: 'En attente', CONFIRME: 'Confirmé', ECHOUE: 'Échoué', REMBOURSE: 'Remboursé' };
const MOYENS: Record<string, string> = { WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', FREE_MONEY: 'Free Money', CARTE: 'Carte bancaire' };

/** Suivre la base contrats (39sb) pour un compte d'opérateur ; la plateforme voit tout. */
export const voitContrats = (moi: Moi) => estPlateforme(moi) || (!!moi.operateurId && moi.permissions.includes('39sb'));
/** BO-D7 : ouverture des pièces réservée aux administrateurs. */
export const ouvrePieces = (moi: Moi) => moi.profils.some((p) => p === 'ADMIN_PLATEFORME' || p === 'ADMIN_OPERATEUR');

export function BadgeContrat({ statut }: { statut: Statut }) {
  return <span className={CLASSES_STATUT[statut]}>{LIBELLES_STATUT[statut]}</span>;
}

const assure = (c: Contrat) => `${c.assure.prenom} ${c.assure.nom}`.trim() || c.assure.telephone;

/** Liste des contrats (BO-T7) : filtres gardés dans l'URL, export CSV. */
export function ContratsListe() {
  const { api } = useSession();
  const { filtres, saisie, setSaisie, changer } = useFiltres('');
  const [params, setParams] = useState({ statut: '' as '' | Statut, du: '', au: '', compagnie: '' });
  const [compagnies, setCompagnies] = useState<components['schemas']['CompagnieAdmin'][]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { api.client.GET('/catalogue/compagnies').then(({ data }) => setCompagnies(data ?? [])); }, [api]);

  const query = { q: filtres.q.length >= 2 ? filtres.q : undefined, statut: params.statut || undefined, du: params.du || undefined, au: params.au || undefined, compagnie: params.compagnie || undefined };
  const cle = JSON.stringify([query, filtres.page]);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/contrats', { params: { query: { ...query, page: filtres.page, taille: 20 } } })).data, cle);

  async function exporter() {
    setErreur(null);
    const { data, error } = await api.client.GET('/contrats/export', { params: { query }, parseAs: 'blob' });
    if (error || !data) { setErreur(messageErreur(error as Probleme)); return; }
    const url = URL.createObjectURL(data as Blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'contrats.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  const maj = (k: keyof typeof params, v: string) => { setParams({ ...params, [k]: v }); changer({ page: 0 }); };
  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Contrats</h1>
          {donnees && <p className="aide">{donnees.totalElements} contrat{donnees.totalElements > 1 ? 's' : ''}</p>}
        </div>
        <button type="button" className="bouton secondaire" onClick={() => void exporter()}><Icone nom="envoi" />Exporter (CSV)</button>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un contrat</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Numéro ou immatriculation" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
        <label className="tri">Statut
          <select value={params.statut} onChange={(e) => maj('statut', e.target.value)}>
            <option value="">Tous</option>
            {(Object.keys(LIBELLES_STATUT) as Statut[]).map((s) => <option key={s} value={s}>{LIBELLES_STATUT[s]}</option>)}
          </select>
        </label>
        {compagnies.length > 0 && (
          <label className="tri">Compagnie
            <select value={params.compagnie} onChange={(e) => maj('compagnie', e.target.value)}>
              <option value="">Toutes</option>
              {compagnies.map((c) => <option key={c.code} value={c.code}>{c.nom}</option>)}
            </select>
          </label>
        )}
        <label className="tri">Du <input type="date" value={params.du} onChange={(e) => maj('du', e.target.value)} /></label>
        <label className="tri">Au <input type="date" value={params.au} onChange={(e) => maj('au', e.target.value)} /></label>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Contrat</th><th scope="col">Assuré</th><th scope="col">Véhicule</th><th scope="col">Compagnie</th><th scope="col">Période</th><th scope="col" className="droite">Payé</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/contrats/${c.id}`} className="lien-ligne code">{c.numero}</Link></td>
                <td><span className="double">{assure(c)}<small>{c.assure.telephone}</small></span></td>
                <td className="code">{c.vehicule.immatriculation}</td>
                <td>{c.compagnie.nom}</td>
                <td>{dateCourte(c.dateDebut)} → {dateCourte(c.dateFin)}</td>
                <td className="droite chiffres">{montantFcfa(c.totalPaye)}</td>
                <td><BadgeContrat statut={c.statut} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun contrat ne correspond à ces filtres.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(page) => changer({ page })} />}
    </>
  );
}

/** Fiche d'un contrat (BO-T7, BO-T8) : résumé, attestation, pièces, paiements, annulation. */
export function ContratFiche() {
  const { id } = useParams();
  const { api, etat } = useSession();
  const [contrat, setContrat] = useState<Contrat | null>(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const moi = etat.statut === 'connecte' ? etat.moi : null;

  useEffect(() => {
    api.client.GET('/contrats/{id}', { params: { path: { id: id! } } }).then(({ data }) => { if (data) setContrat(data); else setIntrouvable(true); });
  }, [api, id, version]);

  if (introuvable) return <><h1 className="titre-page">Contrat introuvable</h1><p className="aide"><Link to="/contrats">Revenir à la liste</Link></p></>;
  if (!contrat || !moi) return <p className="aide" aria-busy="true">Chargement…</p>;

  async function attestation() {
    const { data } = await api.client.GET('/contrats/{id}/attestation', { params: { path: { id: id! } }, parseAs: 'blob' });
    if (data) window.open(URL.createObjectURL(data as Blob), '_blank', 'noopener');
  }

  const recharger = (texte: string) => { setMessage(texte); setVersion((v) => v + 1); };
  const annulable = (contrat.statut === 'ACTIF' || contrat.statut === 'EN_ATTENTE_PAIEMENT') && peut(moi, '39m');
  const v = contrat.vehicule;
  return (
    <>
      <Link to="/contrats" className="retour"><Icone nom="retour" taille={18} />Contrats</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page code">{contrat.numero}</h1>
          <p className="aide"><BadgeContrat statut={contrat.statut} /> · {contrat.compagnie.nom} · du {dateCourte(contrat.dateDebut)} au {dateCourte(contrat.dateFin)}</p>
        </div>
        {contrat.attestationDisponible && <button type="button" className="bouton secondaire" onClick={() => void attestation()}><Icone nom="contrat" />Attestation (PDF)</button>}
      </div>
      {message && <Alerte type="succes">{message}</Alerte>}
      {contrat.annulation && <Alerte>Contrat annulé le {dateCourte(contrat.annulation.le)} : {contrat.annulation.motif}</Alerte>}
      <div className="deux-colonnes">
        <section className="carte">
          <h2 className="titre-carte">Assuré et véhicule</h2>
          <dl className="definitions">
            <dt>Assuré</dt><dd>{assure(contrat)}</dd>
            <dt>Téléphone</dt><dd>{contrat.assure.telephone}</dd>
            <dt>Immatriculation</dt><dd className="code">{v.immatriculation}</dd>
            <dt>Véhicule</dt><dd>Catégorie {v.categorie}, {v.puissanceFiscaleCv} CV, {String(v.energie).toLowerCase().replace('_', ' ')}{v.annee ? `, ${v.annee}` : ''}</dd>
            <dt>Valeurs</dt><dd>à neuf {montantFcfa(v.valeurNeuve)} · déclarée {montantFcfa(v.valeurDeclaree)}</dd>
            {contrat.reseau && <><dt>Réseau</dt><dd>{contrat.reseau.nom}</dd></>}
          </dl>
        </section>
        <section className="carte">
          <h2 className="titre-carte">Garanties et paiement</h2>
          <ul className="liste-simple">
            {contrat.lignes.map((l) => <li key={l.garantie.code}><span className="ligne-libelle">{l.garantie.libelle}</span><span className="chiffres">{montantFcfa(l.montant)}</span></li>)}
          </ul>
          <p><strong>Total payé : {montantFcfa(contrat.totalPaye)}</strong>{contrat.paiement && <> · {MOYENS[contrat.paiement.moyen] ?? contrat.paiement.moyen}, le {dateCourte(contrat.paiement.payeLe)}</>}</p>
        </section>
      </div>
      <Pieces contratId={contrat.id} ouvrir={ouvrePieces(moi)} />
      <Paiements contratId={contrat.id} version={version} peutDeclarer={peut(moi, '39m')} contratAnnule={contrat.statut === 'ANNULE'} surDeclare={() => recharger('Remboursement déclaré.')} />
      {annulable && <Annulation contrat={contrat} surAnnule={() => recharger('Contrat annulé.')} />}
    </>
  );
}

function Pieces({ contratId, ouvrir }: { contratId: string; ouvrir: boolean }) {
  const { api } = useSession();
  const [pieces, setPieces] = useState<components['schemas']['PieceDeposee'][] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { api.client.GET('/contrats/{id}/pieces', { params: { path: { id: contratId } } }).then(({ data }) => setPieces(data ?? [])); }, [api, contratId]);

  async function afficher(type: components['schemas']['TypePiece']) {
    setErreur(null);
    const { data, error } = await api.client.GET('/contrats/{id}/pieces/{typePiece}', { params: { path: { id: contratId, typePiece: type } }, parseAs: 'blob' });
    if (error || !data) { setErreur(messageErreur(error as Probleme)); return; }
    window.open(URL.createObjectURL(data as Blob), '_blank', 'noopener');
  }

  return (
    <section className="carte" aria-labelledby="pieces-contrat">
      <h2 id="pieces-contrat" className="titre-carte">Pièces déposées</h2>
      {pieces && pieces.length === 0 && <p className="aide">Aucune pièce.</p>}
      <ul className="liste-simple">
        {pieces?.map((p) => (
          <li key={p.type}>
            <span className="ligne-libelle">{PIECES.find(([t]) => t === p.type)?.[1] ?? p.type}</span>
            <span className="aide">{p.typeContenu === 'application/pdf' ? 'PDF' : 'Photo'} · {Math.ceil(p.taille / 1024)} Ko · {dateCourte(p.deposeLe)}</span>
            {ouvrir && <button type="button" className="bouton secondaire petit" onClick={() => void afficher(p.type)}><Icone nom="oeil" taille={16} />Ouvrir</button>}
          </li>
        ))}
      </ul>
      {!ouvrir && pieces && pieces.length > 0 && <p className="aide">L'ouverture des pièces est réservée aux administrateurs ; chaque ouverture est enregistrée.</p>}
      {erreur && <Alerte>{erreur}</Alerte>}
    </section>
  );
}

function Paiements({ contratId, version, peutDeclarer, contratAnnule, surDeclare }: {
  contratId: string; version: number; peutDeclarer: boolean; contratAnnule: boolean; surDeclare: () => void;
}) {
  const { api } = useSession();
  const [paiements, setPaiements] = useState<PaiementSuivi[] | null>(null);
  const [declaration, setDeclaration] = useState<string | null>(null);
  useEffect(() => { api.client.GET('/contrats/{id}/paiements', { params: { path: { id: contratId } } }).then(({ data }) => setPaiements(data ?? [])); }, [api, contratId, version]);
  const aDeclarer = (p: PaiementSuivi) => !p.remboursement && ((p.statut === 'CONFIRME' && contratAnnule) || p.statut === 'REMBOURSE');

  return (
    <section className="carte large" aria-labelledby="paiements-contrat">
      <h2 id="paiements-contrat" className="titre-carte">Paiements et notifications</h2>
      <div className="tableau-cadre">
        <table className="tableau compact">
          <thead><tr><th scope="col">Lancé le</th><th scope="col">Moyen</th><th scope="col" className="droite">Montant</th><th scope="col">Statut</th><th scope="col">Notifications</th><th scope="col">Remboursement</th></tr></thead>
          <tbody>
            {paiements?.map((p) => (
              <tr key={p.id}>
                <td>{dateCourte(p.creeLe)}{p.simulateur && <small className="aide"> · simulateur</small>}</td>
                <td>{MOYENS[p.moyen] ?? p.moyen}{p.telephone && <small className="aide"> · {p.telephone}</small>}</td>
                <td className="droite chiffres">{montantFcfa(p.montant)}</td>
                <td>{LIBELLES_PAIEMENT[p.statut] ?? p.statut}</td>
                <td>{p.notifications.length === 0 ? '—' : p.notifications.map((n) => <span key={n.reference + n.recueLe} className="double">{n.prestataire} · {n.reference}<small>{dateCourte(n.recueLe)}{n.traitee ? '' : ' · ignorée'}</small></span>)}</td>
                <td>{p.remboursement ? <span className="double">{p.remboursement.reference} · {montantFcfa(p.remboursement.montant)}<small>le {dateCourte(p.remboursement.le)}{p.remboursement.declarePar && ` · ${p.remboursement.declarePar}`}</small></span>
                  : aDeclarer(p) ? (peutDeclarer ? <button type="button" className="bouton secondaire petit" onClick={() => setDeclaration(p.id)}>Déclarer</button> : 'À rembourser') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {paiements && paiements.length === 0 && <p className="vide">Aucun paiement.</p>}
      </div>
      {declaration && (
        <FormulaireRemboursement montantMax={paiements!.find((p) => p.id === declaration)!.montant}
          surAnnuler={() => setDeclaration(null)}
          surEnvoyer={async (corps) => {
            const { error } = await api.client.POST('/paiements/{id}/remboursement', { params: { path: { id: declaration } }, body: corps });
            if (error) return error as Probleme;
            setDeclaration(null);
            surDeclare();
            return null;
          }} />
      )}
    </section>
  );
}

type Remboursement = components['schemas']['RemboursementSaisie'];
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });

function FormulaireRemboursement({ montantMax, surEnvoyer, surAnnuler }: {
  montantMax: number; surEnvoyer: (r: Remboursement) => Promise<Probleme | null>; surAnnuler: () => void;
}) {
  const [reference, setReference] = useState('');
  const [le, setLe] = useState(aujourdhui());
  const [montant, setMontant] = useState(String(montantMax));
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (!reference.trim()) e.reference = 'Obligatoire.';
    const m = Number(montant.replace(/\s/g, ''));
    if (!Number.isInteger(m) || m < 0 || m > montantMax) e.montant = `Entre 0 et ${montantMax.toLocaleString('fr-FR')} FCFA.`;
    if (!le || le > aujourdhui()) e.le = "Au plus aujourd'hui.";
    setErreurs(e);
    if (Object.keys(e).length) return;
    const p = await surEnvoyer({ reference: reference.trim(), rembourseLe: le, montant: m });
    if (p) { setErreur(p.detail ?? messageErreur(p)); setErreurs(erreursParChamp(p)); }
  }

  return (
    <form className="formulaire encadre" onSubmit={envoyer} noValidate aria-label="Déclarer un remboursement">
      <p className="aide">Remboursement fait hors de l'application (Wave, Orange Money…) : indiquez sa référence.</p>
      <div className="grille">
        <Champ libelle="Référence du remboursement" obligatoire value={reference} onChange={(e) => setReference(e.target.value)} erreur={erreurs.reference} />
        <Champ libelle="Remboursé le" type="date" obligatoire value={le} onChange={(e) => setLe(e.target.value)} erreur={erreurs.le} />
        <Champ libelle="Montant (FCFA)" inputMode="numeric" obligatoire value={montant} onChange={(e) => setMontant(e.target.value)} erreur={erreurs.montant} />
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="actions">
        <button type="button" className="bouton secondaire" onClick={surAnnuler}>Annuler</button>
        <button type="submit" className="bouton principal">Déclarer le remboursement</button>
      </div>
    </form>
  );
}

function Annulation({ contrat, surAnnule }: { contrat: Contrat; surAnnule: () => void }) {
  const { api } = useSession();
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState('');
  const [rembourser, setRembourser] = useState(false);
  const [remboursement, setRemboursement] = useState<Remboursement>({ reference: '', rembourseLe: aujourdhui(), montant: contrat.totalPaye });
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const paye = !!contrat.paiement;

  async function annuler(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    if (motif.trim().length < 3) { setErreur('Indiquez le motif de l’annulation.'); return; }
    if (rembourser && !remboursement.reference.trim()) { setErreur('Indiquez la référence du remboursement, ou déclarez-le plus tard.'); return; }
    setEnvoi(true);
    const { error } = await api.client.POST('/contrats/{id}/annulation', {
      params: { path: { id: contrat.id } }, body: { motif: motif.trim(), remboursement: rembourser ? { ...remboursement, reference: remboursement.reference.trim() } : null },
    });
    setEnvoi(false);
    if (error) { setErreur((error as Probleme).detail ?? messageErreur(error as Probleme)); return; }
    surAnnule();
  }

  if (!ouvert) {
    return <div className="actions gauche"><button type="button" className="bouton danger" onClick={() => setOuvert(true)}>Annuler ce contrat</button></div>;
  }
  return (
    <form className="carte" onSubmit={annuler} noValidate aria-label="Annuler le contrat">
      <h2 className="titre-carte">Annuler le contrat</h2>
      <p className="aide">Le contrat passe « Annulé » et l'attestation n'est plus délivrée. Cette action ne se défait pas.</p>
      <Champ libelle="Motif" obligatoire large value={motif} onChange={(e) => setMotif(e.target.value)} />
      {paye && (
        <label className="case"><input type="checkbox" checked={rembourser} onChange={(e) => setRembourser(e.target.checked)} />
          <span>Le remboursement de {montantFcfa(contrat.totalPaye)} est déjà fait : je le déclare maintenant</span></label>
      )}
      {rembourser && (
        <div className="grille">
          <Champ libelle="Référence du remboursement" obligatoire value={remboursement.reference} onChange={(e) => setRemboursement({ ...remboursement, reference: e.target.value })} />
          <Champ libelle="Remboursé le" type="date" value={remboursement.rembourseLe} onChange={(e) => setRemboursement({ ...remboursement, rembourseLe: e.target.value })} />
          <Champ libelle="Montant (FCFA)" inputMode="numeric" value={String(remboursement.montant)} onChange={(e) => setRemboursement({ ...remboursement, montant: Number(e.target.value.replace(/\s/g, '')) || 0 })} />
        </div>
      )}
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="actions">
        <button type="button" className="bouton secondaire" onClick={() => setOuvert(false)}>Ne pas annuler</button>
        <button type="submit" className="bouton danger" disabled={envoi}>{envoi ? 'Annulation…' : "Confirmer l'annulation"}</button>
      </div>
    </form>
  );
}
