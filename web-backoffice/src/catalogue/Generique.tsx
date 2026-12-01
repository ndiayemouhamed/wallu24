import { useState } from 'react';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Alerte, BadgeStatut } from '../commun/composants';
import { useChargement } from '../commun/useListe';

type Branche = components['schemas']['BrancheAdmin'];
type Ligne = { cle?: string; libelle: string; description?: string | null; actif: boolean; version: number; verrouille?: boolean };
type Cible = { nature: 'branche' | 'sous-branche' | 'garantie'; id: string; slogan?: string | null };

/** Catalogue générique (BO-T2) : libellés et activation des branches, catégories et garanties. */
export function Generique() {
  const { api, etat } = useSession();
  const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/catalogue/branches')).data, 'branches');
  const modifiable = etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.generique);
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string } | null>(null);

  async function enregistrer(cible: Cible, l: Ligne, libelle: string, actif: boolean) {
    setMessage(null);
    const commun = { libelle: libelle.trim(), description: l.description ?? null, actif, version: l.version };
    const { error } = cible.nature === 'branche'
      ? await api.client.PUT('/catalogue/branches/{id}', { params: { path: { id: Number(cible.id) } }, body: { ...commun, slogan: cible.slogan ?? null } })
      : cible.nature === 'sous-branche'
        ? await api.client.PUT('/catalogue/sous-branches/{id}', { params: { path: { id: Number(cible.id) } }, body: { ...commun, slogan: cible.slogan ?? null } })
        : await api.client.PUT('/catalogue/garanties/{code}', { params: { path: { code: cible.id } }, body: commun });
    if (error) { setMessage({ type: 'erreur', texte: (error as Probleme).detail ?? messageErreur(error as Probleme) }); return false; }
    setMessage({ type: 'succes', texte: `« ${libelle.trim()} » enregistré.` });
    recharger();
    return true;
  }

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Catalogue générique</h1>
          <p className="aide">Branches, catégories de véhicule et garanties communes à toutes les compagnies. Une garantie désactivée n'est plus proposée.</p>
        </div>
      </div>
      {message && <Alerte type={message.type}>{message.texte}</Alerte>}
      <div aria-busy={chargement} className="formulaire">
        {donnees?.map((b: Branche) => (
          <section key={b.id} className="carte" aria-labelledby={`branche-${b.id}`}>
            <h2 id={`branche-${b.id}`} className="titre-carte">{b.libelle} <span className="code">{b.type}</span></h2>
            <LigneEditable ligne={{ cle: `b${b.id}`, ...b }} modifiable={modifiable} nature="Branche"
              surEnregistrer={(lib, act) => enregistrer({ nature: 'branche', id: String(b.id), slogan: b.slogan }, b, lib, act)} />
            {b.sousBranches.length > 0 && <h3 className="sous-titre">Catégories</h3>}
            {b.sousBranches.map((s) => (
              <LigneEditable key={s.id} ligne={{ cle: `s${s.id}`, ...s }} code={s.categorie} modifiable={modifiable} nature="Catégorie"
                surEnregistrer={(lib, act) => enregistrer({ nature: 'sous-branche', id: String(s.id), slogan: s.slogan }, s, lib, act)} />
            ))}
            {b.garanties.length > 0 && <h3 className="sous-titre">Garanties</h3>}
            {b.garanties.map((g) => (
              <LigneEditable key={g.code} ligne={{ cle: g.code, ...g, verrouille: g.obligatoire }} code={g.code} modifiable={modifiable} nature="Garantie"
                surEnregistrer={(lib, act) => enregistrer({ nature: 'garantie', id: g.code }, g, lib, act)} />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function LigneEditable({ ligne, code, modifiable, nature, surEnregistrer }: {
  ligne: Ligne; code?: string; modifiable: boolean; nature: string; surEnregistrer: (libelle: string, actif: boolean) => Promise<boolean>;
}) {
  const [edition, setEdition] = useState(false);
  const [libelle, setLibelle] = useState(ligne.libelle);
  const [actif, setActif] = useState(ligne.actif);
  if (!edition) {
    return (
      <div className="ligne-catalogue">
        {code && <span className="code">{code}</span>}
        <span className="ligne-libelle">{ligne.libelle}</span>
        {ligne.verrouille && <span className="aide">obligatoire</span>}
        <BadgeStatut statut={ligne.actif ? 'ACTIF' : 'INACTIF'} />
        {modifiable && <button type="button" className="bouton secondaire petit" aria-label={`Modifier ${nature.toLowerCase()} ${ligne.libelle}`}
          onClick={() => { setLibelle(ligne.libelle); setActif(ligne.actif); setEdition(true); }}>Modifier</button>}
      </div>
    );
  }
  return (
    <div className="ligne-catalogue edition">
      {code && <span className="code">{code}</span>}
      <label className="ligne-libelle">
        <span className="visuellement-cache">Libellé</span>
        <input value={libelle} onChange={(e) => setLibelle(e.target.value)} />
      </label>
      <label className="case">
        <input type="checkbox" checked={actif} disabled={ligne.verrouille} onChange={(e) => setActif(e.target.checked)} />Active
      </label>
      <button type="button" className="bouton secondaire petit" onClick={() => setEdition(false)}>Annuler</button>
      <button type="button" className="bouton principal petit" disabled={libelle.trim().length < 2}
        onClick={async () => { if (await surEnregistrer(libelle, actif)) setEdition(false); }}>Enregistrer</button>
    </div>
  );
}
