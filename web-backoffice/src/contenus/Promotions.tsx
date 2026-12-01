import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '../api/schema';
import type { Moi, Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';

type Promotion = components['schemas']['Promotion'];
type Saisie = { titre: string; texte: string; compagnie: string; debut: string; fin: string; ordre: string; actif: boolean };
export const voitPromotions = (moi: Moi) => estPlateforme(moi) || moi.permissions.includes('42gp');
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
const VIDE = (): Saisie => ({ titre: '', texte: '', compagnie: '', debut: aujourdhui(), fin: aujourdhui(), ordre: '1', actif: true });

export function verifierPromotion(s: Saisie): Record<string, string> {
  const e: Record<string, string> = {};
  if (s.titre.trim().length < 2) e.titre = '2 caractères minimum.';
  if (!s.debut) e.debut = 'Obligatoire.';
  if (!s.fin) e.fin = 'Obligatoire.';
  else if (s.debut && s.fin < s.debut) e.fin = 'Au plus tôt le jour de début.';
  if (!/^[1-9]\d*$/.test(s.ordre)) e.ordre = 'Nombre entier, 1 en premier.';
  return e;
}

/** Promotions de l'accueil de l'application (BO-T11). */
export function Promotions() {
  const { api } = useSession();
  const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/contenus/promotions')).data, 'promotions');
  const [compagnies, setCompagnies] = useState<{ code: string; nom: string }[]>([]);
  const [edition, setEdition] = useState<Promotion | 'nouvelle' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { api.client.GET('/catalogue/compagnies').then(({ data }) => setCompagnies(data ?? [])); }, [api]);

  async function supprimer(p: Promotion) {
    if (!window.confirm(`Supprimer « ${p.titre} » ?`)) return;
    await api.client.DELETE('/contenus/promotions/{id}', { params: { path: { id: p.id } } });
    setMessage('Promotion supprimée.');
    recharger();
  }

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Promotions de l'accueil</h1>
          <p className="aide">Affichées dans l'application du jour de début au jour de fin inclus, si actives. Une promotion expirée disparaît seule.</p>
        </div>
        {edition === null && <button type="button" className="bouton principal" onClick={() => { setMessage(null); setEdition('nouvelle'); }}><Icone nom="plus" />Nouvelle promotion</button>}
      </div>
      {message && <Alerte type="succes">{message}</Alerte>}
      {edition !== null && <Formulaire promotion={edition === 'nouvelle' ? null : edition} compagnies={compagnies}
        surFermer={(texte) => { setEdition(null); if (texte) { setMessage(texte); recharger(); } }} />}
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Promotion</th><th scope="col">Période</th><th scope="col">Ordre</th><th scope="col">Statut</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
          <tbody>
            {donnees?.map((p) => (
              <tr key={p.id}>
                <td><span className="double">{p.titre}<small>{[p.texte, p.compagnie].filter(Boolean).join(' · ')}{p.image ? ' · avec image' : ''}</small></span></td>
                <td>{dateCourte(p.debut)} → {dateCourte(p.fin)}</td>
                <td className="chiffres">{p.ordre}</td>
                <td>{p.enCours ? <span className="badge actif">En ligne</span> : !p.actif ? <span className="badge inactif">Désactivée</span>
                  : p.fin < aujourdhui() ? <span className="badge inactif">Expirée</span> : <span className="badge brouillon">Programmée</span>}</td>
                <td className="actions-ligne">
                  <button type="button" className="bouton secondaire petit" onClick={() => { setMessage(null); setEdition(p); }}>Modifier</button>
                  <button type="button" className="bouton secondaire petit" aria-label={`Supprimer ${p.titre}`} onClick={() => void supprimer(p)}><Icone nom="corbeille" taille={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.length === 0 && <p className="vide">Aucune promotion.</p>}
      </div>
    </>
  );
}

function Formulaire({ promotion, compagnies, surFermer }: { promotion: Promotion | null; compagnies: { code: string; nom: string }[]; surFermer: (message?: string) => void }) {
  const { api } = useSession();
  const [s, setS] = useState<Saisie>(promotion ? { titre: promotion.titre, texte: promotion.texte ?? '', compagnie: promotion.compagnie ?? '',
    debut: promotion.debut, fin: promotion.fin, ordre: String(promotion.ordre), actif: promotion.actif } : VIDE());
  const [image, setImage] = useState<File | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    const e = verifierPromotion(s);
    if (image && (!['image/png', 'image/jpeg'].includes(image.type) || image.size > 1024 * 1024)) e.image = 'PNG ou JPG, 1 Mo maximum.';
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    const corps = { titre: s.titre.trim(), texte: s.texte.trim() || null, compagnie: s.compagnie || null, lien: 'SIMULATION' as const,
      debut: s.debut, fin: s.fin, ordre: Number(s.ordre), actif: s.actif, version: promotion?.version ?? null };
    const rep = promotion
      ? await api.client.PUT('/contenus/promotions/{id}', { params: { path: { id: promotion.id } }, body: corps })
      : await api.client.POST('/contenus/promotions', { body: corps });
    if (rep.error) { setErreurs(erreursParChamp(rep.error as Probleme)); setErreur(messageErreur(rep.error as Probleme)); return; }
    if (image) {
      const { error } = await api.client.PUT('/contenus/promotions/{id}/image', {
        params: { path: { id: rep.data!.id } }, body: image as unknown as string, bodySerializer: (b: unknown) => b as BodyInit,
        headers: { 'Content-Type': image.type } });
      if (error) { setErreur(`Promotion enregistrée, mais l'image est refusée : ${messageErreur(error as Probleme)}`); return; }
    }
    surFermer(promotion ? 'Promotion modifiée.' : 'Promotion créée.');
  }

  return (
    <form className="carte" onSubmit={enregistrer} noValidate aria-label={promotion ? 'Modifier la promotion' : 'Nouvelle promotion'}>
      <h2 className="titre-carte">{promotion ? 'Modifier la promotion' : 'Nouvelle promotion'}</h2>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="grille">
        <Champ libelle="Titre" obligatoire value={s.titre} onChange={maj('titre')} erreur={erreurs.titre} maxLength={80} />
        <Champ libelle="Texte" value={s.texte} onChange={maj('texte')} erreur={erreurs.texte} maxLength={200} />
        <Liste libelle="Compagnie mise en avant" value={s.compagnie} onChange={maj('compagnie')}>
          <option value="">Aucune</option>
          {compagnies.map((c) => <option key={c.code} value={c.code}>{c.nom}</option>)}
        </Liste>
        <Champ libelle="Du" type="date" obligatoire value={s.debut} onChange={maj('debut')} erreur={erreurs.debut} />
        <Champ libelle="Au" type="date" obligatoire value={s.fin} onChange={maj('fin')} erreur={erreurs.fin} />
        <Champ libelle="Ordre d'affichage" inputMode="numeric" obligatoire value={s.ordre} onChange={maj('ordre')} erreur={erreurs.ordre} />
        <Liste libelle="Statut" value={s.actif ? 'ACTIF' : 'INACTIF'} onChange={(e) => setS({ ...s, actif: e.target.value === 'ACTIF' })}>
          <option value="ACTIF">Active</option><option value="INACTIF">Désactivée</option>
        </Liste>
        <label className="champ">Image (PNG ou JPG, 1 Mo)
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
          {erreurs.image && <span className="erreur-champ">{erreurs.image}</span>}
        </label>
      </div>
      <div className="actions">
        <button type="button" className="bouton secondaire" onClick={() => surFermer()}>Annuler</button>
        <button type="submit" className="bouton principal">Enregistrer</button>
      </div>
    </form>
  );
}
