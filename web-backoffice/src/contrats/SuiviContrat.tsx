import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '../api/schema';
import type { Moi, Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { PIECES } from '../parametres/ParametresSouscription';
import { montantFcfa } from '../tarifs/modeleRc';
import { MOYENS, type Contrat } from './outils';

/** Suivi d'un contrat par le back office : pièces (BO-T7, BO-D7), paiements, remboursement et annulation (BO-T8). */

type PaiementSuivi = components['schemas']['PaiementSuivi'];

export const LIBELLES_PAIEMENT: Record<string, string> = { EN_ATTENTE_CONFIRMATION: 'En attente', CONFIRME: 'Confirmé', ECHOUE: 'Échoué', REMBOURSE: 'Remboursé' };

/** BO-D7 : ouverture des pièces réservée aux administrateurs. */
export const ouvrePieces = (moi: Moi) => moi.profils.some((p) => p === 'ADMIN_PLATEFORME' || p === 'ADMIN_OPERATEUR');

export function Pieces({ contratId, ouvrir }: { contratId: string; ouvrir: boolean }) {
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

export function Paiements({ contratId, version, peutDeclarer, contratAnnule, surDeclare }: {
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
                <td>{MOYENS[p.moyen as keyof typeof MOYENS] ?? p.moyen}{p.telephone && <small className="aide"> · {p.telephone}</small>}</td>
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

export function Annulation({ contrat, surAnnule }: { contrat: Contrat; surAnnule: () => void }) {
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
