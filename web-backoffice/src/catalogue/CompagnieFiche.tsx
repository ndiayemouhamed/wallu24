import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Liste } from '../commun/composants';
import { E164, EMAIL, versE164 } from '../commun/saisie';
import { Logo } from '../organisation/Logo';

type Compagnie = components['schemas']['CompagnieAdmin'];
type ProduitResume = components['schemas']['ProduitResume'];
type Saisie = { code: string; nom: string; adresse: string; contactNom: string; telephone: string; email: string; registreCommerce: string };
const VIDE: Saisie = { code: '', nom: '', adresse: '', contactNom: '', telephone: '', email: '', registreCommerce: '' };

export function verifierCompagnie(s: Saisie, creation: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (creation && !/^[A-Z][A-Z0-9]{1,19}$/.test(s.code.trim())) e.code = 'Majuscules et chiffres, 2 à 20 caractères (ex. SONAM).';
  if (s.nom.trim().length < 2) e.nom = s.nom.trim() ? '2 caractères minimum.' : 'Obligatoire.';
  if (s.telephone.trim() && !E164.test(versE164(s.telephone))) e.telephone = 'Numéro invalide, par exemple 33 889 00 00.';
  if (s.email.trim() && !EMAIL.test(s.email.trim())) e.email = 'Adresse e-mail invalide.';
  return e;
}

const ouNull = (v: string) => (v.trim() ? v.trim() : null);

/** Fiche d'une compagnie (BO-T2) : identité, activation, logo et produits. */
export function CompagnieFiche() {
  const { code } = useParams();
  const creation = !code;
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [saisie, setSaisie] = useState<Saisie>(VIDE);
  const [existante, setExistante] = useState<Compagnie | null>(null);
  const [actif, setActif] = useState(true);
  const [produits, setProduits] = useState<ProduitResume[]>([]);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>((location.state as { cree?: boolean } | null)?.cree ? 'Compagnie créée. Ajoutez son logo puis ses produits.' : null);
  const [envoi, setEnvoi] = useState(false);
  const [introuvable, setIntrouvable] = useState(false);

  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const modifiable = !!moi && peut(moi, PERMISSIONS_CATALOGUE.compagnies);
  const produitsModifiables = !!moi && peut(moi, PERMISSIONS_CATALOGUE.produits);

  useEffect(() => {
    if (creation) return;
    api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: code! } } }).then(({ data }) => {
      if (!data) { setIntrouvable(true); return; }
      setExistante(data);
      setActif(data.actif);
      setSaisie({ code: data.code, nom: data.nom, adresse: data.adresse ?? '', contactNom: data.contactNom ?? '',
        telephone: data.telephone ?? '', email: data.email ?? '', registreCommerce: data.registreCommerce ?? '' });
    });
    api.client.GET('/catalogue/produits').then(({ data }) => setProduits((data ?? []).filter((p) => p.compagnie === code)));
  }, [api, code, creation]);

  if (introuvable) return <><h1 className="titre-page">Compagnie introuvable</h1><p className="aide"><Link to="/compagnies">Revenir à la liste</Link></p></>;
  if (creation && moi && !modifiable) return <><h1 className="titre-page">Nouvelle compagnie</h1><Alerte>Votre compte ne peut pas créer de compagnie.</Alerte></>;

  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => { setSaisie({ ...saisie, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const locales = verifierCompagnie(saisie, creation);
    setErreurs(locales);
    if (Object.keys(locales).length) { setErreur('Certains champs sont à corriger.'); return; }
    const commun = {
      nom: saisie.nom.trim(), adresse: ouNull(saisie.adresse), contactNom: ouNull(saisie.contactNom),
      telephone: saisie.telephone.trim() ? versE164(saisie.telephone) : null, email: ouNull(saisie.email),
      registreCommerce: ouNull(saisie.registreCommerce),
    };
    setEnvoi(true);
    const rep = creation
      ? await api.client.POST('/catalogue/compagnies', { body: { ...commun, code: saisie.code.trim() } })
      : await api.client.PUT('/catalogue/compagnies/{code}', { params: { path: { code: code! } }, body: { ...commun, actif, version: existante!.version } });
    setEnvoi(false);
    if (rep.error) {
      const p = rep.error as Probleme;
      setErreurs(erreursParChamp(p));
      setErreur(messageErreur(p));
      return;
    }
    if (creation) navigate(`/compagnies/${rep.data!.code}`, { replace: true, state: { cree: true } });
    else { setExistante(rep.data!); setSucces(actif ? 'Modifications enregistrées.' : 'Modifications enregistrées. La compagnie n\'apparaît plus dans les simulations.'); }
  }

  const lecture = !modifiable;
  const p = { disabled: lecture || envoi };
  return (
    <>
      <Link to="/compagnies" className="retour"><Icone nom="retour" taille={18} />Compagnies</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{creation ? 'Nouvelle compagnie' : existante?.nom ?? '…'}</h1>
          <p className="aide">{creation ? 'Le code ne change plus après la création. Les champs marqués * sont obligatoires.'
            : existante && <>Code <span className="code">{existante.code}</span> · <BadgeStatut statut={existante.actif ? 'ACTIF' : 'INACTIF'} /></>}</p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Identité</h2>
          <div className="grille">
            {creation && <Champ libelle="Code" obligatoire value={saisie.code} onChange={(e) => maj('code')({ target: { value: e.target.value.toUpperCase() } })} erreur={erreurs.code} aide="Ex. SONAM" {...p} />}
            <Champ libelle="Nom" obligatoire value={saisie.nom} onChange={maj('nom')} erreur={erreurs.nom} {...p} />
            <Champ libelle="Téléphone du service client" inputMode="tel" value={saisie.telephone} onChange={maj('telephone')} erreur={erreurs.telephone} aide="Bouton « Appeler » de l'application" {...p} />
            <Champ libelle="E-mail" type="email" value={saisie.email} onChange={maj('email')} erreur={erreurs.email} {...p} />
            <Champ libelle="Adresse" large value={saisie.adresse} onChange={maj('adresse')} erreur={erreurs.adresse} {...p} />
            <Champ libelle="Contact" value={saisie.contactNom} onChange={maj('contactNom')} erreur={erreurs.contactNom} {...p} />
            <Champ libelle="Registre du commerce" value={saisie.registreCommerce} onChange={maj('registreCommerce')} erreur={erreurs.registreCommerce} {...p} />
            {!creation && (
              <Liste libelle="Statut" value={actif ? 'ACTIF' : 'INACTIF'} onChange={(e) => setActif(e.target.value === 'ACTIF')} {...p}>
                <option value="ACTIF">Active : proposée dans les simulations</option><option value="INACTIF">Inactive : retirée des simulations</option>
              </Liste>
            )}
          </div>
        </section>
        {!lecture && (
          <div className="actions">
            <Link to="/compagnies" className="bouton secondaire">Annuler</Link>
            <button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : creation ? 'Créer la compagnie' : 'Enregistrer'}</button>
          </div>
        )}
      </form>
      {!creation && existante && <Logo cible={{ type: 'compagnies', id: existante.code }} modifiable={modifiable} />}
      {!creation && existante && <ProduitsCompagnie compagnie={existante.code} produits={produits} modifiable={produitsModifiables} />}
    </>
  );
}

function ProduitsCompagnie({ compagnie, produits, modifiable }: { compagnie: string; produits: ProduitResume[]; modifiable: boolean }) {
  const { api } = useSession();
  const navigate = useNavigate();
  const [branches, setBranches] = useState<components['schemas']['BrancheAdmin'][]>([]);
  const [branche, setBranche] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { api.client.GET('/catalogue/branches').then(({ data }) => setBranches(data ?? [])); }, [api]);
  const libres = branches.filter((b) => !produits.some((p) => p.brancheId === b.id));

  async function ajouter() {
    setErreur(null);
    const { data, error } = await api.client.POST('/catalogue/produits', { body: { compagnie, brancheId: Number(branche) } });
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    navigate(`/produits/${data!.code}`);
  }

  return (
    <section className="carte" aria-labelledby="produits-compagnie">
      <h2 id="produits-compagnie" className="titre-carte">Produits</h2>
      {produits.length === 0 ? <p className="aide">Aucun produit : la compagnie n'apparaît dans aucune simulation.</p> : (
        <ul className="liste-simple">
          {produits.map((p) => (
            <li key={p.code}>
              <Link to={`/produits/${p.code}`} className="lien-ligne">{p.brancheLibelle}</Link>
              <span className="aide">{p.nombreCategories} catégorie{p.nombreCategories > 1 ? 's' : ''} · {p.nombreGaranties} garantie{p.nombreGaranties > 1 ? 's' : ''}</span>
              <BadgeStatut statut={p.actif ? 'ACTIF' : 'INACTIF'} />
            </li>
          ))}
        </ul>
      )}
      {modifiable && libres.length > 0 && (
        <div className="ligne-actions">
          <Liste libelle="Nouvelle branche" value={branche} onChange={(e) => setBranche(e.target.value)}>
            <option value="">Choisir une branche</option>
            {libres.map((b) => <option key={b.id} value={b.id}>{b.libelle}</option>)}
          </Liste>
          <button type="button" className="bouton secondaire" disabled={!branche} onClick={() => void ajouter()}><Icone nom="plus" />Ajouter le produit</button>
        </div>
      )}
      {erreur && <Alerte>{erreur}</Alerte>}
    </section>
  );
}
