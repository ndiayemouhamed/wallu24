import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import type { components } from '../api/schema';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { usePaysProposes } from '../commun/pays';
import { E164, EMAIL, nettoyer, versE164 } from '../commun/saisie';
import { Logo } from './Logo';
import { useOperateurs } from './ReseauxListe';

type Reseau = components['schemas']['Reseau'];
type Formulaire = {
  operateurId: string; code: string; nom: string; adresse: string; ville: string; pays: string; telephone: string;
  email: string; siteWeb: string; ninea: string; registreCommerce: string; tauxRemuneration: string;
};
const VIDE: Formulaire = { operateurId: '', code: '', nom: '', adresse: '', ville: '', pays: 'SN', telephone: '', email: '', siteWeb: '', ninea: '', registreCommerce: '', tauxRemuneration: '' };
export const CODE_RESEAU = /^[A-Z0-9][A-Z0-9-]{1,29}$/;

/** « 12,5 » ou « 12.50 » → 12.5 ; null si ce n'est pas un taux entre 0 et 100 à 2 décimales. */
export function lireTaux(s: string): number | null {
  const t = s.trim().replace(',', '.').replace('%', '').trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n >= 0 && n <= 100 ? n : null;
}

export function verifierReseau(f: Formulaire, creation: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  const requis: (keyof Formulaire)[] = ['nom', 'adresse', 'ville', 'telephone', 'email', 'tauxRemuneration', ...(creation ? (['operateurId', 'code'] as const) : [])];
  for (const k of requis) if (!f[k].trim()) e[k] = 'Obligatoire.';
  if (creation && f.code.trim() && !CODE_RESEAU.test(f.code.trim())) e.code = 'Majuscules, chiffres et tirets, 2 à 30 caractères.';
  if (f.telephone.trim() && !E164.test(versE164(f.telephone))) e.telephone = 'Numéro invalide, par exemple 77 412 08 15.';
  if (f.email.trim() && !EMAIL.test(f.email.trim())) e.email = 'Adresse e-mail invalide.';
  if (f.tauxRemuneration.trim() && lireTaux(f.tauxRemuneration) === null) e.tauxRemuneration = 'Un pourcentage entre 0 et 100, 2 décimales au plus.';
  if (f.siteWeb.trim() && !/^https?:\/\/\S+\.\S+/.test(f.siteWeb.trim())) e.siteWeb = 'Adresse web invalide, par exemple https://exemple.sn';
  return e;
}

export function ReseauFiche() {
  const { id } = useParams();
  const creation = !id;
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const plateforme = !!moi && estPlateforme(moi);
  const operateurs = useOperateurs();
  const [f, setF] = useState<Formulaire>({ ...VIDE, operateurId: moi?.operateurId ?? '' });
  const [existant, setExistant] = useState<Reseau | null>(null);
  const [statut, setStatut] = useState<'ACTIF' | 'INACTIF'>('ACTIF');
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>((location.state as { cree?: boolean } | null)?.cree ? 'Réseau créé. Vous pouvez maintenant ajouter son logo.' : null);
  const [envoi, setEnvoi] = useState(false);
  const [introuvable, setIntrouvable] = useState(false);

  useEffect(() => {
    if (creation) return;
    api.client.GET('/reseaux/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
      if (!data) { setIntrouvable(true); return; }
      setExistant(data);
      setStatut(data.statut);
      setF({ operateurId: data.operateurId, code: data.code, nom: data.nom, adresse: data.adresse, ville: data.ville, pays: data.pays,
        telephone: data.telephone, email: data.email, siteWeb: data.siteWeb ?? '', ninea: data.ninea ?? '', registreCommerce: data.registreCommerce ?? '',
        tauxRemuneration: String(data.tauxRemuneration).replace('.', ',') });
    });
  }, [api, id, creation]);

  // Liste déroulante : pays activés dans l'onglet « Pays » ; une fiche existante garde le sien.
  const paysProposes = usePaysProposes(api.client, existant?.pays);
  const paysCourant = f.pays;
  useEffect(() => {
    if (paysProposes.length && !paysProposes.some((x) => x.code === paysCourant)) setF((v) => ({ ...v, pays: paysProposes[0].code }));
  }, [paysProposes, paysCourant]);

  const operateurCible = creation ? f.operateurId : existant?.operateurId;
  const modifiable = !!moi && (plateforme || (!!moi.operateurId && moi.operateurId === operateurCible && moi.permissions.includes('37mc')));
  if (introuvable) return <><h1 className="titre-page">Réseau introuvable</h1><p className="aide"><Link to="/reseaux">Revenir à la liste</Link></p></>;
  if (creation && moi && !plateforme && !(moi.operateurId && moi.permissions.includes('37mc')))
    return <><h1 className="titre-page">Nouveau réseau</h1><Alerte>Votre compte ne peut pas créer de réseau.</Alerte></>;

  const maj = (k: keyof Formulaire) => (e: { target: { value: string } }) => { setF({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase() : e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const locales = verifierReseau(f, creation);
    setErreurs(locales);
    if (Object.keys(locales).length) { setErreur('Certains champs sont à corriger.'); return; }
    const commun = nettoyer({ nom: f.nom, adresse: f.adresse, ville: f.ville, pays: f.pays, telephone: versE164(f.telephone), email: f.email,
      siteWeb: f.siteWeb, ninea: f.ninea, registreCommerce: f.registreCommerce }, ['siteWeb', 'ninea', 'registreCommerce']);
    const corps = { ...commun, tauxRemuneration: lireTaux(f.tauxRemuneration)! };
    setEnvoi(true);
    const rep = creation
      ? await api.client.POST('/reseaux', { body: { ...corps, operateurId: f.operateurId, code: f.code.trim() } })
      : await api.client.PUT('/reseaux/{id}', { params: { path: { id: id! } }, body: { ...corps, statut, version: existant!.version } });
    setEnvoi(false);
    if (rep.error) { const p = rep.error as Probleme; setErreurs(erreursParChamp(p)); setErreur(messageErreur(p)); return; }
    if (creation) navigate(`/reseaux/${rep.data!.id}`, { replace: true, state: { cree: true } });
    else { setExistant(rep.data!); setSucces('Modifications enregistrées.'); }
  }

  const lecture = !creation && !modifiable;
  const p = { disabled: lecture || envoi };
  return (
    <>
      <Link to="/reseaux" className="retour"><Icone nom="retour" taille={18} />Réseaux</Link>
      <h1 className="titre-page">{creation ? 'Nouveau réseau' : existant?.nom ?? '…'}</h1>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Rattachement</h2>
          <div className="grille">
            {creation && plateforme ? (
              <Liste libelle="Opérateur" obligatoire value={f.operateurId} onChange={maj('operateurId')} erreur={erreurs.operateurId} {...p}>
                <option value="">Choisir…</option>
                {operateurs.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
              </Liste>
            ) : (
              <Champ libelle="Opérateur" value={operateurs.find((o) => o.id === operateurCible)?.nom ?? ''} disabled readOnly />
            )}
            <Champ libelle="Code" obligatoire={creation} value={f.code} onChange={maj('code')} erreur={erreurs.code}
              aide={creation ? 'Majuscules, chiffres et tirets. Il ne pourra plus être modifié.' : 'Non modifiable.'}
              disabled={!creation || p.disabled} className="code" />
            <Champ libelle="Rémunération (%)" obligatoire inputMode="decimal" value={f.tauxRemuneration} onChange={maj('tauxRemuneration')}
              erreur={erreurs.tauxRemuneration} aide="Part des frais de transaction reversée au réseau." {...p} />
            {!creation && (
              <Liste libelle="Statut" value={statut} onChange={(e) => setStatut(e.target.value as 'ACTIF')} {...p}>
                <option value="ACTIF">Actif</option><option value="INACTIF">Inactif</option>
              </Liste>
            )}
          </div>
        </section>
        <section className="carte">
          <h2 className="titre-carte">Coordonnées</h2>
          <div className="grille">
            <Champ libelle="Nom" obligatoire value={f.nom} onChange={maj('nom')} erreur={erreurs.nom} {...p} />
            <Champ libelle="Site web" value={f.siteWeb} onChange={maj('siteWeb')} erreur={erreurs.siteWeb} placeholder="https://" {...p} />
            <Champ libelle="Adresse du siège" obligatoire large value={f.adresse} onChange={maj('adresse')} erreur={erreurs.adresse} {...p} />
            <Champ libelle="Ville" obligatoire value={f.ville} onChange={maj('ville')} erreur={erreurs.ville} {...p} />
            <Liste libelle="Pays" obligatoire value={f.pays} onChange={maj('pays')} erreur={erreurs.pays} {...p}>
              {paysProposes.map((x) => <option key={x.code} value={x.code}>{x.libelle}</option>)}
            </Liste>
            <Champ libelle="Téléphone" obligatoire inputMode="tel" value={f.telephone} onChange={maj('telephone')} erreur={erreurs.telephone} {...p} />
            <Champ libelle="E-mail" obligatoire type="email" value={f.email} onChange={maj('email')} erreur={erreurs.email} {...p} />
            <Champ libelle="NINEA" value={f.ninea} onChange={maj('ninea')} erreur={erreurs.ninea} {...p} />
            <Champ libelle="Registre du commerce" value={f.registreCommerce} onChange={maj('registreCommerce')} erreur={erreurs.registreCommerce} {...p} />
          </div>
        </section>
        {!lecture && (
          <div className="actions">
            <Link to="/reseaux" className="bouton secondaire">Annuler</Link>
            <button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : creation ? 'Créer le réseau' : 'Enregistrer'}</button>
          </div>
        )}
      </form>
      {!creation && existant && <Logo cible={{ type: 'reseaux', id: existant.id }} modifiable={modifiable} />}
    </>
  );
}
