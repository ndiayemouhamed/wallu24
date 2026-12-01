import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';

type Moyen = components['schemas']['MoyenPaiement'];
type TypePiece = components['schemas']['TypePiece'];

export const MOYENS: [Moyen, string][] = [['WAVE', 'Wave'], ['ORANGE_MONEY', 'Orange Money'], ['FREE_MONEY', 'Free Money'], ['CARTE', 'Carte bancaire']];
export const PIECES: [TypePiece, string][] = [
  ['CARTE_GRISE_RECTO', 'Carte grise (recto)'], ['CARTE_GRISE_VERSO', 'Carte grise (verso)'],
  ['PIECE_IDENTITE_RECTO', "Pièce d'identité (recto)"], ['PIECE_IDENTITE_VERSO', "Pièce d'identité (verso)"],
];

/** « 4,5 » → 4.5 ; null si hors 0 à 100 ou plus de 2 décimales. */
export function lirePourcent(v: string): number | null {
  const t = v.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100 ? n : null;
}

/** Paramètres de la souscription (BO-T6) ; modifiables par la plateforme. */
export function ParametresSouscription() {
  const { api, etat } = useSession();
  const [frais, setFrais] = useState('');
  const [validite, setValidite] = useState('');
  const [conservation, setConservation] = useState('');
  const [moyens, setMoyens] = useState<Moyen[]>([]);
  const [modification, setModification] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const modifiable = etat.statut === 'connecte' && estPlateforme(etat.moi);

  function remplir(p: components['schemas']['ParametresSouscription']) {
    setFrais(String(p.fraisOperationDefaut).replace('.', ','));
    setValidite(String(p.validiteDevisMinutes));
    setConservation(String(p.conservationDevisJours));
    setMoyens(p.moyensPaiement);
    setModification(p.modifieLe ? `Modifiés le ${dateCourte(p.modifieLe)}${p.modifiePar ? ` par ${p.modifiePar}` : ''}.` : null);
  }

  useEffect(() => { api.client.GET('/parametres/souscription').then(({ data }) => { if (data) remplir(data); }); }, [api]);

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const e: Record<string, string> = {};
    const taux = lirePourcent(frais);
    if (taux === null) e.fraisOperationDefaut = 'Pourcentage de 0 à 100, 2 décimales au plus.';
    if (!/^\d+$/.test(validite) || Number(validite) < 5 || Number(validite) > 1440) e.validiteDevisMinutes = 'De 5 à 1 440 minutes.';
    if (!/^\d+$/.test(conservation) || Number(conservation) < 1 || Number(conservation) > 90) e.conservationDevisJours = 'De 1 à 90 jours.';
    if (moyens.length === 0) e.moyensPaiement = 'Gardez au moins un moyen de paiement.';
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    setEnvoi(true);
    const { data, error } = await api.client.PUT('/parametres/souscription', {
      body: { fraisOperationDefaut: taux!, validiteDevisMinutes: Number(validite), conservationDevisJours: Number(conservation), moyensPaiement: moyens },
    });
    setEnvoi(false);
    if (error) { setErreurs(erreursParChamp(error as Probleme)); setErreur(messageErreur(error as Probleme)); return; }
    remplir(data!);
    setSucces('Paramètres enregistrés. Ils s’appliquent aux prochains devis.');
  }

  const p = { disabled: !modifiable || envoi };
  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Paramètres de la souscription</h1>
          <p className="aide">{modification ?? 'Valeurs par défaut.'} Le taux propre à un opérateur se règle sur sa fiche ; les pièces exigées, sur la fiche de chaque produit.</p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        {!modifiable && <Alerte>Seul un administrateur plateforme peut modifier ces paramètres.</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Devis et frais</h2>
          <div className="grille">
            <Champ libelle="Frais d'opération par défaut (%)" inputMode="decimal" value={frais} onChange={(e) => setFrais(e.target.value)} erreur={erreurs.fraisOperationDefaut} aide="Pourcentage de la prime nette, ventes sans opérateur" {...p} />
            <Champ libelle="Validité d'un devis (minutes)" inputMode="numeric" value={validite} onChange={(e) => setValidite(e.target.value)} erreur={erreurs.validiteDevisMinutes} aide="Prix garanti pendant cette durée" {...p} />
            <Champ libelle="Conservation des devis enregistrés (jours)" inputMode="numeric" value={conservation} onChange={(e) => setConservation(e.target.value)} erreur={erreurs.conservationDevisJours} aide="« Mes simulations » de l'application" {...p} />
          </div>
        </section>
        <fieldset className="carte">
          <legend className="titre-carte">Moyens de paiement proposés</legend>
          <div className="cases">
            {MOYENS.map(([m, l]) => (
              <label key={m} className="case">
                <input type="checkbox" checked={moyens.includes(m)} onChange={() => setMoyens(moyens.includes(m) ? moyens.filter((x) => x !== m) : [...moyens, m])} {...p} />{l}
              </label>
            ))}
          </div>
          {erreurs.moyensPaiement && <span className="erreur-champ">{erreurs.moyensPaiement}</span>}
        </fieldset>
        {modifiable && <div className="actions"><button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button></div>}
      </form>
    </>
  );
}

/** Pièces exigées pour un produit (BO-T6), sur la fiche produit. */
export function PiecesExigees({ produit }: { produit: string }) {
  const { api, etat } = useSession();
  const [pieces, setPieces] = useState<TypePiece[] | null>(null);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string } | null>(null);
  const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
  useEffect(() => {
    api.client.GET('/catalogue/produits/{code}/pieces-requises', { params: { path: { code: produit } } }).then(({ data }) => setPieces(data?.pieces ?? null));
  }, [api, produit]);
  if (!pieces) return null;

  async function enregistrer() {
    setMessage(null);
    const { data, error } = await api.client.PUT('/catalogue/produits/{code}/pieces-requises', { params: { path: { code: produit } }, body: { pieces: pieces! } });
    if (error) { setMessage({ type: 'erreur', texte: messageErreur(error as Probleme) }); return; }
    setPieces(data!.pieces);
    setMessage({ type: 'succes', texte: 'Pièces exigées enregistrées.' });
  }

  return (
    <fieldset className="carte">
      <legend className="titre-carte">Pièces exigées avant le paiement</legend>
      <div className="cases">
        {PIECES.map(([t, l]) => (
          <label key={t} className="case">
            <input type="checkbox" disabled={!modifiable} checked={pieces.includes(t)} onChange={() => setPieces(pieces.includes(t) ? pieces.filter((x) => x !== t) : [...pieces, t])} />{l}
          </label>
        ))}
      </div>
      {message && <Alerte type={message.type}>{message.texte}</Alerte>}
      {modifiable && <div className="actions"><button type="button" className="bouton secondaire" onClick={() => void enregistrer()}>Enregistrer les pièces</button></div>}
    </fieldset>
  );
}

/** Taux des frais d'opération d'un opérateur (P1), sur sa fiche. */
export function FraisOperateur({ operateurId, modifiable }: { operateurId: string; modifiable: boolean }) {
  const { api } = useSession();
  const [taux, setTaux] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string } | null>(null);
  useEffect(() => {
    api.client.GET('/operateurs/{id}/frais-operation', { params: { path: { id: operateurId } } }).then(({ data }) => { if (data) setTaux(String(data.taux).replace('.', ',')); });
  }, [api, operateurId]);
  if (taux === null) return null;

  async function enregistrer() {
    setMessage(null);
    const n = lirePourcent(taux!);
    if (n === null) { setMessage({ type: 'erreur', texte: 'Pourcentage de 0 à 100, 2 décimales au plus.' }); return; }
    const { data, error } = await api.client.PUT('/operateurs/{id}/frais-operation', { params: { path: { id: operateurId } }, body: { taux: n } });
    if (error) { setMessage({ type: 'erreur', texte: messageErreur(error as Probleme) }); return; }
    setTaux(String(data!.taux).replace('.', ','));
    setMessage({ type: 'succes', texte: 'Taux enregistré pour les prochains devis.' });
  }

  return (
    <section className="carte" aria-labelledby="frais-operateur">
      <h2 id="frais-operateur" className="titre-carte">Frais d'opération</h2>
      <div className="ligne-actions">
        <Champ libelle="Taux (% de la prime nette)" inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} disabled={!modifiable} />
        {modifiable && <button type="button" className="bouton secondaire" onClick={() => void enregistrer()}>Enregistrer le taux</button>}
      </div>
      {message && <Alerte type={message.type}>{message.texte}</Alerte>}
      <p className="aide">Sans taux propre, le taux par défaut des <Link to="/parametres">paramètres de la souscription</Link> s'applique.</p>
    </section>
  );
}
