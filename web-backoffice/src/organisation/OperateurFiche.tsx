import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { usePaysProposes } from '../commun/pays';
import { E164, EMAIL, nettoyer, versE164 } from '../commun/saisie';
import { Logo } from './Logo';
import { FraisOperateur } from '../parametres/ParametresSouscription';

type Saisie = components['schemas']['OperateurSaisie'];
type Operateur = components['schemas']['Operateur'];
const VIDE: Saisie = { nom: '', adresse: '', ville: '', pays: 'SN', telephone: '', email: '', contactNom: '', contactPrenom: '', contactTelephone: '', contactEmail: '', ninea: '', registreCommerce: '', siteWeb: '' };

/** Contrôles locaux, alignés sur le contrat ; le serveur reste juge (unicité, etc.). */
export function verifierOperateur(s: Saisie): Record<string, string> {
  const e: Record<string, string> = {};
  const requis: (keyof Saisie)[] = ['nom', 'adresse', 'ville', 'telephone', 'email', 'contactNom', 'contactPrenom', 'contactTelephone', 'contactEmail', 'ninea', 'registreCommerce'];
  for (const k of requis) if (!String(s[k] ?? '').trim()) e[k] = 'Obligatoire.';
  if (s.nom.trim() && s.nom.trim().length < 2) e.nom = '2 caractères minimum.';
  for (const k of ['telephone', 'contactTelephone'] as const) if (s[k].trim() && !E164.test(versE164(s[k]))) e[k] = 'Numéro invalide, par exemple 77 412 08 15.';
  for (const k of ['email', 'contactEmail'] as const) if (s[k].trim() && !EMAIL.test(s[k].trim())) e[k] = 'Adresse e-mail invalide.';
  if (s.siteWeb && s.siteWeb.trim() && !/^https?:\/\/\S+\.\S+/.test(s.siteWeb.trim())) e.siteWeb = 'Adresse web invalide, par exemple https://exemple.sn';
  return e;
}

export function OperateurFiche() {
  const { id } = useParams();
  const creation = !id;
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [saisie, setSaisie] = useState<Saisie>(VIDE);
  const [existant, setExistant] = useState<Operateur | null>(null);
  const [statut, setStatut] = useState<'ACTIF' | 'INACTIF'>('ACTIF');
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>((location.state as { cree?: boolean } | null)?.cree ? 'Opérateur créé. Vous pouvez maintenant ajouter son logo.' : null);
  const [envoi, setEnvoi] = useState(false);
  const [introuvable, setIntrouvable] = useState(false);

  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const modifiable = !!moi && (estPlateforme(moi) || (moi.operateurId === id && moi.permissions.includes('48gco')));

  useEffect(() => {
    if (creation) return;
    api.client.GET('/operateurs/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
      if (!data) { setIntrouvable(true); return; }
      setExistant(data);
      setStatut(data.statut);
      setSaisie({ ...VIDE, ...Object.fromEntries(Object.keys(VIDE).map((k) => [k, (data as Record<string, unknown>)[k] ?? ''])) } as Saisie);
    });
  }, [api, id, creation]);

  // Liste déroulante : pays activés dans l'onglet « Pays » ; une fiche existante garde le sien.
  const paysProposes = usePaysProposes(api.client, existant?.pays);
  const paysCourant = saisie.pays;
  useEffect(() => {
    if (paysProposes.length && !paysProposes.some((x) => x.code === paysCourant)) setSaisie((v) => ({ ...v, pays: paysProposes[0].code }));
  }, [paysProposes, paysCourant]);

  if (introuvable) return <><h1 className="titre-page">Opérateur introuvable</h1><p className="aide"><Link to="/operateurs">Revenir à la liste</Link></p></>;
  if (creation && moi && !estPlateforme(moi)) return <><h1 className="titre-page">Nouvel opérateur</h1><Alerte>Seul un administrateur plateforme peut créer un opérateur.</Alerte></>;

  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => { setSaisie({ ...saisie, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const locales = verifierOperateur(saisie);
    setErreurs(locales);
    if (Object.keys(locales).length) { setErreur('Certains champs sont à corriger.'); return; }
    const corps = nettoyer({ ...saisie, telephone: versE164(saisie.telephone), contactTelephone: versE164(saisie.contactTelephone) }, ['siteWeb']);
    setEnvoi(true);
    const rep = creation
      ? await api.client.POST('/operateurs', { body: corps })
      : await api.client.PUT('/operateurs/{id}', { params: { path: { id: id! } }, body: { ...corps, statut, version: existant!.version } });
    setEnvoi(false);
    if (rep.error) {
      const p = rep.error as Probleme;
      setErreurs(erreursParChamp(p));
      setErreur(messageErreur(p));
      return;
    }
    if (creation) navigate(`/operateurs/${rep.data!.id}`, { replace: true, state: { cree: true } });
    else { setExistant(rep.data!); setSucces('Modifications enregistrées.'); }
  }

  const lecture = !creation && !modifiable;
  const p = { disabled: lecture || envoi };
  return (
    <>
      <Link to="/operateurs" className="retour"><Icone nom="retour" taille={18} />Opérateurs</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{creation ? 'Nouvel opérateur' : existant?.nom ?? '…'}</h1>
          <p className="aide">{creation
            ? "Le code (par exemple SN-TERANGA-0007) est attribué à l'enregistrement et ne change plus. Les champs marqués * sont obligatoires."
            : existant && <>Code <span className="code">{existant.code}</span></>}</p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Identité</h2>
          <div className="grille">
            <Champ libelle="Nom" obligatoire value={saisie.nom} onChange={maj('nom')} erreur={erreurs.nom} {...p} />
            <Champ libelle="Site web" value={saisie.siteWeb ?? ''} onChange={maj('siteWeb')} erreur={erreurs.siteWeb} placeholder="https://" {...p} />
            <Champ libelle="Adresse" obligatoire large value={saisie.adresse} onChange={maj('adresse')} erreur={erreurs.adresse} {...p} />
            <Champ libelle="Ville" obligatoire value={saisie.ville} onChange={maj('ville')} erreur={erreurs.ville} {...p} />
            <Liste libelle="Pays" obligatoire value={saisie.pays} onChange={maj('pays')} erreur={erreurs.pays} {...p}>
              {paysProposes.map((x) => <option key={x.code} value={x.code}>{x.libelle}</option>)}
            </Liste>
            <Champ libelle="Téléphone" obligatoire inputMode="tel" value={saisie.telephone} onChange={maj('telephone')} erreur={erreurs.telephone} {...p} />
            <Champ libelle="E-mail" obligatoire type="email" value={saisie.email} onChange={maj('email')} erreur={erreurs.email} {...p} />
          </div>
        </section>
        <section className="carte">
          <h2 className="titre-carte">Contact principal</h2>
          <div className="grille">
            <Champ libelle="Prénom" obligatoire value={saisie.contactPrenom} onChange={maj('contactPrenom')} erreur={erreurs.contactPrenom} {...p} />
            <Champ libelle="Nom" obligatoire value={saisie.contactNom} onChange={maj('contactNom')} erreur={erreurs.contactNom} {...p} />
            <Champ libelle="Téléphone" obligatoire inputMode="tel" value={saisie.contactTelephone} onChange={maj('contactTelephone')} erreur={erreurs.contactTelephone} {...p} />
            <Champ libelle="E-mail" obligatoire type="email" value={saisie.contactEmail} onChange={maj('contactEmail')} erreur={erreurs.contactEmail} {...p} />
          </div>
        </section>
        <section className="carte">
          <h2 className="titre-carte">Informations légales</h2>
          <div className="grille">
            <Champ libelle="NINEA" obligatoire value={saisie.ninea} onChange={maj('ninea')} erreur={erreurs.ninea} {...p} />
            <Champ libelle="Registre du commerce" obligatoire value={saisie.registreCommerce} onChange={maj('registreCommerce')} erreur={erreurs.registreCommerce} {...p} />
            {!creation && (
              <Liste libelle="Statut" value={statut} onChange={(e) => setStatut(e.target.value as 'ACTIF')} {...p}>
                <option value="ACTIF">Actif</option><option value="INACTIF">Inactif</option>
              </Liste>
            )}
          </div>
        </section>
        {!lecture && (
          <div className="actions">
            <Link to="/operateurs" className="bouton secondaire">Annuler</Link>
            <button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : creation ? "Créer l'opérateur" : 'Enregistrer'}</button>
          </div>
        )}
      </form>
      {!creation && existant && <Logo cible={{ type: 'operateurs', id: existant.id }} modifiable={modifiable} />}
      {!creation && existant && <FraisOperateur operateurId={existant.id} modifiable={modifiable} />}
    </>
  );
}
