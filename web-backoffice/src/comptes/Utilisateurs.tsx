import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ, Liste, Pagination } from '../commun/composants';
import { dateCourte, EMAIL } from '../commun/saisie';
import { useChargement, useFiltres } from '../commun/useListe';

type Utilisateur = components['schemas']['UtilisateurBackOffice'];
type Profil = components['schemas']['ProfilAttribuable'];
export const LIBELLES_PROFIL: Record<string, string> = {
  ADMIN_PLATEFORME: 'Administrateur plateforme', ADMIN_OPERATEUR: "Administrateur d'opérateur", GESTIONNAIRE_OPERATEUR: "Gestionnaire d'opérateur",
};

/** Utilisateurs du back office (BO-T10). */
export function UtilisateursListe() {
  const { api } = useSession();
  const { filtres, saisie, setSaisie, changer } = useFiltres('');
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/utilisateurs', {
    params: { query: { q: filtres.q.length >= 2 ? filtres.q : undefined, page: filtres.page, taille: 20 } },
  })).data, JSON.stringify(filtres));
  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Utilisateurs du back office</h1>
          <p className="aide">Administrateurs et gestionnaires. Chaque compte a un profil ; un mot de passe provisoire est remis à la création.</p>
        </div>
        <Link to="/utilisateurs/nouveau" className="bouton principal"><Icone nom="plus" />Nouvel utilisateur</Link>
      </div>
      <div className="filtres">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher un utilisateur</span>
          <Icone nom="loupe" />
          <input type="search" placeholder="Login, nom ou e-mail" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        </label>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Login</th><th scope="col">Nom</th><th scope="col">Profil</th><th scope="col">Opérateur</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.contenu.map((u) => (
              <tr key={u.id}>
                <td><Link to={`/utilisateurs/${u.id}`} className="lien-ligne code">{u.login}</Link></td>
                <td>{u.nom ?? '—'}</td>
                <td>{u.profil ? LIBELLES_PROFIL[u.profil] ?? u.profil : '—'}</td>
                <td>{u.operateurNom ?? 'Plateforme'}</td>
                <td><BadgeStatut statut={u.actif ? 'ACTIF' : 'INACTIF'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.contenu.length === 0 && <p className="vide">Aucun utilisateur.</p>}
      </div>
      {donnees && <Pagination page={donnees.page} totalPages={donnees.totalPages} total={donnees.totalElements} surPage={(page) => changer({ page })} />}
    </>
  );
}

function MotDePasse({ login, motDePasse }: { login: string; motDePasse: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <div className="alerte succes mot-de-passe" role="status">
      <p>Mot de passe provisoire de <strong>{login}</strong>, affiché une seule fois : transmettez-le à la personne.</p>
      <p><code className="secret">{motDePasse}</code>
        <button type="button" className="bouton secondaire petit" onClick={() => { void navigator.clipboard?.writeText(motDePasse); setCopie(true); }}>{copie ? 'Copié' : 'Copier'}</button></p>
    </div>
  );
}

export function UtilisateurFiche() {
  const { id } = useParams();
  const creation = !id;
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const [profils, setProfils] = useState<Profil[]>([]);
  const [operateurs, setOperateurs] = useState<{ id: string; nom: string }[]>([]);
  const [existant, setExistant] = useState<Utilisateur | null>(null);
  const [s, setS] = useState({ login: '', nom: '', email: '', profil: '', operateurId: '', actif: true });
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const location = useLocation();
  const [secret, setSecret] = useState<{ login: string; motDePasse: string } | null>((location.state as { secret?: { login: string; motDePasse: string } } | null)?.secret ?? null);
  const [introuvable, setIntrouvable] = useState(false);
  const plateforme = etat.statut === 'connecte' && estPlateforme(etat.moi);
  const moi = etat.statut === 'connecte' ? etat.moi : null;

  useEffect(() => {
    api.client.GET('/utilisateurs/profils').then(({ data }) => setProfils(data ?? []));
    if (plateforme) api.client.GET('/operateurs', { params: { query: { taille: 100 } } }).then(({ data }) => setOperateurs((data?.contenu ?? []).map((o) => ({ id: o.id, nom: o.nom }))));
    if (!creation) {
      api.client.GET('/utilisateurs/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
        if (!data) { setIntrouvable(true); return; }
        setExistant(data);
        setS({ login: data.login, nom: data.nom ?? '', email: data.email ?? '', profil: data.profil ?? '', operateurId: data.operateurId ?? '', actif: data.actif });
      });
    }
  }, [api, id, creation, plateforme]);

  if (introuvable) return <><h1 className="titre-page">Utilisateur introuvable</h1><p className="aide"><Link to="/utilisateurs">Revenir à la liste</Link></p></>;
  const profil = profils.find((p) => p.code === s.profil);
  const soiMeme = !!existant && existant.id === moi?.id;
  const maj = (k: keyof typeof s) => (e: { target: { value: string } }) => { setS({ ...s, [k]: e.target.value }); setErreurs({ ...erreurs, [k]: '' }); };

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const e: Record<string, string> = {};
    if (creation && !/^[a-z][a-z0-9._-]{2,63}$/.test(s.login)) e.login = 'Minuscules, chiffres, point ou tiret ; 3 à 64 caractères (ex. awa.diop).';
    if (s.email.trim() && !EMAIL.test(s.email.trim())) e.email = 'Adresse e-mail invalide.';
    if (!s.profil) e.profil = 'Choisissez un profil.';
    if (creation && plateforme && profil?.avecOperateur && !s.operateurId) e.operateurId = "Choisissez l'opérateur.";
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    if (creation) {
      const { data, error } = await api.client.POST('/utilisateurs', { body: {
        login: s.login, nom: s.nom.trim() || null, email: s.email.trim() || null, profil: s.profil,
        operateurId: plateforme && profil?.avecOperateur ? s.operateurId : null } });
      if (error) { setErreurs(erreursParChamp(error as Probleme)); setErreur(messageErreur(error as Probleme)); return; }
      navigate(`/utilisateurs/${data!.utilisateur.id}`, { replace: true, state: { secret: { login: data!.utilisateur.login, motDePasse: data!.motDePasseProvisoire } } });
      return;
    }
    const { data, error } = await api.client.PUT('/utilisateurs/{id}', { params: { path: { id: id! } }, body: {
      nom: s.nom.trim() || null, email: s.email.trim() || null, profil: s.profil, actif: s.actif } });
    if (error) { setErreurs(erreursParChamp(error as Probleme)); setErreur((error as Probleme).detail ?? messageErreur(error as Probleme)); return; }
    setExistant(data!);
    setSucces(data!.actif ? 'Modifications enregistrées.' : 'Compte désactivé : ses sessions sont fermées.');
  }

  async function reinitialiser() {
    setErreur(null); setSucces(null);
    const { data, error } = await api.client.POST('/utilisateurs/{id}/mot-de-passe', { params: { path: { id: id! } } });
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setSecret({ login: data!.utilisateur.login, motDePasse: data!.motDePasseProvisoire });
  }

  return (
    <>
      <Link to="/utilisateurs" className="retour"><Icone nom="retour" taille={18} />Utilisateurs</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{creation ? 'Nouvel utilisateur' : existant?.login ?? '…'}</h1>
          {existant && <p className="aide">{existant.operateurNom ?? 'Plateforme'} · créé le {dateCourte(existant.creeLe)}</p>}
        </div>
        {!creation && existant && !soiMeme && <button type="button" className="bouton secondaire" onClick={() => void reinitialiser()}>Nouveau mot de passe provisoire</button>}
      </div>
      {secret && <MotDePasse {...secret} />}
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <div className="grille">
            {creation && <Champ libelle="Login" obligatoire value={s.login} onChange={(e) => maj('login')({ target: { value: e.target.value.toLowerCase() } })} erreur={erreurs.login} aide="Ex. awa.diop" />}
            <Champ libelle="Nom" value={s.nom} onChange={maj('nom')} erreur={erreurs.nom} />
            <Champ libelle="E-mail" type="email" value={s.email} onChange={maj('email')} erreur={erreurs.email} />
            <Liste libelle="Profil" obligatoire value={s.profil} onChange={maj('profil')} erreur={erreurs.profil} disabled={soiMeme}>
              <option value="">Choisir un profil</option>
              {profils.filter((p) => creation || p.avecOperateur === !!existant?.operateurId).map((p) => <option key={p.code} value={p.code}>{p.libelle}</option>)}
              {!creation && s.profil && !profils.some((p) => p.code === s.profil) && <option value={s.profil}>{LIBELLES_PROFIL[s.profil] ?? s.profil}</option>}
            </Liste>
            {creation && plateforme && profil?.avecOperateur && (
              <Liste libelle="Opérateur" obligatoire value={s.operateurId} onChange={maj('operateurId')} erreur={erreurs.operateurId}>
                <option value="">Choisir un opérateur</option>
                {operateurs.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
              </Liste>
            )}
            {!creation && (
              <Liste libelle="Statut" value={s.actif ? 'ACTIF' : 'INACTIF'} onChange={(e) => setS({ ...s, actif: e.target.value === 'ACTIF' })} disabled={soiMeme}>
                <option value="ACTIF">Actif</option><option value="INACTIF">Désactivé : connexion refusée</option>
              </Liste>
            )}
          </div>
        </section>
        <div className="actions">
          <Link to="/utilisateurs" className="bouton secondaire">Annuler</Link>
          <button type="submit" className="bouton principal">{creation ? "Créer l'utilisateur" : 'Enregistrer'}</button>
        </div>
      </form>
    </>
  );
}
