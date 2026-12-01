import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, BadgeStatut, Champ } from '../commun/composants';
import { useChargement } from '../commun/useListe';
import { PiecesExigees } from '../parametres/ParametresSouscription';

type Produit = components['schemas']['Produit'];

/** Produits : offre de chaque compagnie sur une branche (BO-T2). */
export function ProduitsListe() {
  const { api } = useSession();
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/catalogue/produits')).data, 'produits');
  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Offres des compagnies</h1>
          <p className="aide">Un produit est l'offre d'une compagnie sur une branche. Pour en créer un, ouvrez la fiche de la compagnie.</p>
        </div>
      </div>
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Produit</th><th scope="col">Compagnie</th><th scope="col">Branche</th><th scope="col" className="droite">Catégories</th><th scope="col" className="droite">Garanties</th><th scope="col">Statut</th></tr></thead>
          <tbody>
            {donnees?.map((p) => (
              <tr key={p.code}>
                <td><Link to={`/produits/${p.code}`} className="lien-ligne">{p.libelle ?? p.code}</Link></td>
                <td>{p.compagnieNom}</td>
                <td>{p.brancheLibelle}</td>
                <td className="droite chiffres">{p.nombreCategories}</td>
                <td className="droite chiffres">{p.nombreGaranties}</td>
                <td><BadgeStatut statut={p.actif ? 'ACTIF' : 'INACTIF'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.length === 0 && <p className="vide">Aucun produit.</p>}
      </div>
    </>
  );
}

/** Ce qui manque pour activer le produit (mêmes règles que le serveur, qui reste juge). */
export function manquesProduit(p: Pick<Produit, 'brancheType' | 'categories' | 'garanties'>, categories: string[], garanties: string[]): string[] {
  const m: string[] = [];
  if (categories.length === 0) m.push('Proposer au moins une catégorie.');
  for (const g of p.garanties) if (g.obligatoire && !garanties.includes(g.code)) m.push(`Accorder la garantie obligatoire ${g.libelle}.`);
  if (p.brancheType === 'AUTO') {
    for (const c of p.categories) if (categories.includes(c.categorie) && !c.bareme) m.push(`Aucun barème RC pour ${c.libelle} : importez-le d'abord.`);
  }
  return m;
}

export function ProduitFiche() {
  const { code } = useParams();
  const { api, etat } = useSession();
  const [produit, setProduit] = useState<Produit | null>(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [libelle, setLibelle] = useState('');
  const [description, setDescription] = useState('');
  const [actif, setActif] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [garanties, setGaranties] = useState<string[]>([]);
  const [erreur, setErreur] = useState<{ texte: string; details: string[] } | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);

  function remplir(p: Produit) {
    setProduit(p);
    setLibelle(p.libelle ?? '');
    setDescription(p.description ?? '');
    setActif(p.actif);
    setCategories(p.categories.filter((c) => c.proposee).map((c) => c.categorie));
    setGaranties(p.garanties.filter((g) => g.accordee).map((g) => g.code));
  }

  useEffect(() => {
    api.client.GET('/catalogue/produits/{code}', { params: { path: { code: code! } } }).then(({ data }) => {
      if (data) remplir(data); else setIntrouvable(true);
    });
  }, [api, code]);

  if (introuvable) return <><h1 className="titre-page">Produit introuvable</h1><p className="aide"><Link to="/produits">Revenir à la liste</Link></p></>;
  if (!produit) return <p className="aide" aria-busy="true">Chargement…</p>;

  const basculer = (liste: string[], valeur: string) => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);
  const manques = manquesProduit(produit, categories, garanties);

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    if (actif && manques.length) { setErreur({ texte: 'Le produit ne peut pas être activé :', details: manques }); return; }
    setEnvoi(true);
    const { data, error } = await api.client.PUT('/catalogue/produits/{code}', {
      params: { path: { code: code! } },
      body: { libelle: libelle.trim() || null, description: description.trim() || null, slogan: produit!.slogan ?? null, actif, categories, garanties, version: produit!.version },
    });
    setEnvoi(false);
    if (error) {
      const p = error as Probleme;
      setErreur({ texte: p.code === 'PRODUIT_INCOMPLET' ? 'Le produit ne peut pas être activé :' : messageErreur(p), details: (p.erreurs ?? []).map((e) => e.message) });
      return;
    }
    remplir(data!);
    setSucces('Produit enregistré.');
  }

  const p = { disabled: !modifiable || envoi };
  return (
    <>
      <Link to={`/compagnies/${produit.compagnie}`} className="retour"><Icone nom="retour" taille={18} />{produit.compagnieNom}</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{produit.compagnieNom} · {produit.brancheLibelle}</h1>
          <p className="aide">Code <span className="code">{produit.code}</span> · <BadgeStatut statut={produit.actif ? 'ACTIF' : 'INACTIF'} /></p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur.texte}{erreur.details.length > 0 && <ul>{erreur.details.map((d) => <li key={d}>{d}</li>)}</ul>}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Présentation</h2>
          <div className="grille">
            <Champ libelle="Nom commercial" value={libelle} onChange={(e) => setLibelle(e.target.value)} {...p} />
            <Champ libelle="Description" large value={description} onChange={(e) => setDescription(e.target.value)} {...p} />
          </div>
        </section>
        <fieldset className="carte">
          <legend className="titre-carte">Catégories proposées</legend>
          <div className="cases">
            {produit.categories.map((c) => (
              <label key={c.categorie} className="case">
                <input type="checkbox" checked={categories.includes(c.categorie)} onChange={() => setCategories(basculer(categories, c.categorie))} {...p} />
                <span>{c.libelle} <span className="code">{c.categorie}</span>{produit.brancheType === 'AUTO' && !c.bareme && <span className="aide"> · sans barème RC</span>}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="carte">
          <legend className="titre-carte">Garanties accordées</legend>
          <div className="cases">
            {produit.garanties.map((g) => (
              <label key={g.code} className="case">
                <input type="checkbox" checked={garanties.includes(g.code)} onChange={() => setGaranties(basculer(garanties, g.code))} {...p} />
                <span>{g.libelle} <span className="code">{g.code}</span>{g.obligatoire && <span className="aide"> · obligatoire</span>}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <section className="carte">
          <h2 className="titre-carte">Statut</h2>
          <label className="case">
            <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} {...p} />
            <span>Produit actif : proposé dans les simulations</span>
          </label>
          {actif && manques.length > 0 && <Alerte>Pour activer ce produit :<ul>{manques.map((m) => <li key={m}>{m}</li>)}</ul></Alerte>}
        </section>
        {modifiable && (
          <div className="actions">
            <Link to={`/compagnies/${produit.compagnie}`} className="bouton secondaire">Annuler</Link>
            <button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        )}
      </form>
      <PiecesExigees produit={produit.code} />
    </>
  );
}
