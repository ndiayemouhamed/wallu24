import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Carte, Definitions } from '../commun/composants';
import { horodatage, jour } from '../sinistres/outils';
import { BadgeContrat } from './ContratsListe';
import { fcfa, MOYENS, nomAssure, telecharger, type Contrat } from './outils';

const ENERGIES: Record<string, string> = {
  ESSENCE: 'Essence', DIESEL: 'Diesel', HYBRIDE_ESSENCE: 'Hybride essence', HYBRIDE_DIESEL: 'Hybride diesel', ELECTRIQUE: 'Électrique',
};
const LIGNES: Record<string, string> = { NON_ACCORDEE: 'Non accordée', NON_DISPONIBLE: 'Non proposée' };

/** Fiche d'un contrat : assuré, véhicule, garanties, montants, paiement et documents. */
export function ContratFiche() {
  const { id } = useParams();
  const { api } = useSession();
  const [contrat, setContrat] = useState<Contrat | null>(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    api.client.GET('/contrats/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
      if (data) setContrat(data); else setIntrouvable(true);
    });
  }, [api, id]);

  if (introuvable) return <><h1 className="titre-page">Contrat introuvable</h1><p className="aide"><Link to="/contrats">Revenir à la liste</Link></p></>;
  if (!contrat) return <p className="aide" aria-busy="true">Chargement…</p>;
  const c = contrat;
  const v = c.vehicule;

  async function document(type: 'attestation' | 'note-operation') {
    setErreur(null);
    const chemin = type === 'attestation' ? '/contrats/{id}/attestation' : '/contrats/{id}/note-operation';
    const { data } = await api.client.GET(chemin, { params: { path: { id: c.id } }, parseAs: 'blob' });
    if (!data) { setErreur("Le document n'a pas pu être téléchargé."); return; }
    telecharger(data as Blob, `${type}-${c.numero}.pdf`);
  }

  return (
    <>
      <Link to="/contrats" className="retour"><Icone nom="retour" taille={18} />Contrats</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page titre-sinistre"><span className="code">{c.numero}</span><BadgeContrat statut={c.statut} /></h1>
          <p className="aide">Souscrit le {horodatage(c.creeLe)} · du {jour(c.dateDebut)} au {jour(c.dateFin)}</p>
        </div>
        {c.attestationDisponible && (
          <div className="actions-entete">
            <button type="button" className="bouton secondaire" onClick={() => document('note-operation')}>Note d'opération</button>
            <button type="button" className="bouton principal" onClick={() => document('attestation')}>Attestation</button>
          </div>
        )}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!c.attestationDisponible && <p className="aide">L'attestation et la note d'opération seront disponibles une fois le contrat payé.</p>}
      <div className="colonnes">
        <div className="colonne">
          <Carte titre="Assuré">
            <Definitions lignes={[['Nom', nomAssure(c)], ['Téléphone', <a href={`tel:${c.assure.telephone}`}>{c.assure.telephone}</a>]]} />
          </Carte>
          <Carte titre="Véhicule">
            <Definitions lignes={[
              ['Immatriculation', <span className="code">{v.immatriculation}</span>],
              ...(v.marque ? [['Marque', v.marque] as [string, string]] : []),
              ['Catégorie', String(v.categorie)], ['Énergie', ENERGIES[v.energie] ?? v.energie],
              ['Puissance', `${v.puissanceFiscaleCv} CV`], ['Places', String(v.nombrePlaces)], ['Année', String(v.annee)],
              ['Valeur à neuf', fcfa(v.valeurNeuve)], ['Valeur déclarée', fcfa(v.valeurDeclaree)],
            ]} />
          </Carte>
          <Carte titre="Garanties">
            <Definitions lignes={c.lignes.map((l) => [l.garantie.libelle, l.statut === 'ACCORDEE' && l.montant != null ? fcfa(l.montant) : (LIGNES[l.statut] ?? l.statut)])} />
          </Carte>
        </div>
        <div className="colonne">
          <Carte titre="Montants">
            <dl className="montants">
              <div><dt>Prime TTC ({c.compagnie.nom})</dt><dd>{fcfa(c.primeTtc)}</dd></div>
              <div><dt>Frais d'opération</dt><dd>{fcfa(c.fraisOperation)}</dd></div>
              <div className="total"><dt>Total payé</dt><dd>{fcfa(c.totalPaye)}</dd></div>
            </dl>
          </Carte>
          <Carte titre="Vente et paiement">
            <Definitions lignes={[
              ['Compagnie', c.compagnie.nom],
              ['Vendu par', c.reseau ? `${c.reseau.nom} (${c.reseau.code})` : 'Application mobile'],
              ['Moyen de paiement', c.paiement ? MOYENS[c.paiement.moyen] : 'Pas encore payé'],
              ...(c.paiement ? [['Payé le', horodatage(c.paiement.payeLe)] as [string, string]] : []),
            ]} />
          </Carte>
        </div>
      </div>
    </>
  );
}
