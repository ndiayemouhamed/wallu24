import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '../api/schema';
import type { Moi, Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';

type Fonctionnalite = components['schemas']['Fonctionnalite'];
type Seuils = components['schemas']['SeuilsMiseAJour'];
type Saisie = {
  code: string; libelle: string; description: string; actif: boolean;
  android: boolean; ios: boolean; web: boolean; versionMin: string; pourcentage: string;
};

/** Pilotage de l'application mobile : réservé à la plateforme. */
export const voitApplication = (moi: Moi) => estPlateforme(moi);

const VIDE: Saisie = { code: '', libelle: '', description: '', actif: false, android: true, ios: true, web: true, versionMin: '', pourcentage: '100' };

export function verifierFonctionnalite(s: Saisie, creation: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (creation && !/^[a-z][a-z0-9_]{1,39}$/.test(s.code)) e.code = 'Minuscules, chiffres et _ (ex. : declaration_sinistre).';
  if (s.libelle.trim().length < 2) e.libelle = '2 caractères minimum.';
  if (s.versionMin.trim() && !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s.versionMin.trim())) e.versionMin = 'Format 1.2.3.';
  if (!/^\d{1,3}$/.test(s.pourcentage) || Number(s.pourcentage) > 100) e.pourcentage = 'De 0 à 100.';
  if (!s.android && !s.ios && !s.web) e.plateformes = 'Au moins une plateforme.';
  return e;
}

const plateformes = (f: Fonctionnalite) => [f.android && 'Android', f.ios && 'iOS', f.web && 'Web'].filter(Boolean).join(', ');

/** Feature flags : activer une fonctionnalité de l'application sans nouvelle version. */
export function Fonctionnalites() {
  const { api } = useSession();
  const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/application/fonctionnalites')).data, 'fonctionnalites');
  const [edition, setEdition] = useState<Fonctionnalite | 'nouvelle' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function supprimer(f: Fonctionnalite) {
    if (!window.confirm(`Supprimer « ${f.libelle} » ? L'application la considérera comme désactivée.`)) return;
    await api.client.DELETE('/application/fonctionnalites/{code}', { params: { path: { code: f.code } } });
    setMessage('Fonctionnalité supprimée.');
    recharger();
  }

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Fonctionnalités de l'application</h1>
          <p className="aide">Feature flags : l'application les relit à chaque ouverture. Une fonctionnalité inconnue ou supprimée est désactivée.
            Le pourcentage active la fonctionnalité pour une partie des téléphones seulement (toujours les mêmes).</p>
        </div>
        {edition === null && <button type="button" className="bouton principal" onClick={() => { setMessage(null); setEdition('nouvelle'); }}><Icone nom="plus" />Nouvelle fonctionnalité</button>}
      </div>
      {message && <Alerte type="succes">{message}</Alerte>}
      {edition !== null && <FormulaireFonctionnalite fonctionnalite={edition === 'nouvelle' ? null : edition}
        surFermer={(texte) => { setEdition(null); if (texte) { setMessage(texte); recharger(); } }} />}
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Fonctionnalité</th><th scope="col">Plateformes</th><th scope="col">Version min.</th><th scope="col">Part</th><th scope="col">Statut</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
          <tbody>
            {donnees?.map((f) => (
              <tr key={f.code}>
                <td><span className="double">{f.libelle}<small>{f.code}{f.description ? ` · ${f.description}` : ''} · modifiée le {dateCourte(f.modifieLe)}</small></span></td>
                <td>{plateformes(f)}</td>
                <td>{f.versionMin ?? '—'}</td>
                <td className="chiffres">{f.pourcentage} %</td>
                <td>{f.actif ? <span className="badge actif">Activée</span> : <span className="badge inactif">Désactivée</span>}</td>
                <td className="actions-ligne">
                  <button type="button" className="bouton secondaire petit" onClick={() => { setMessage(null); setEdition(f); }}>Modifier</button>
                  <button type="button" className="bouton secondaire petit" aria-label={`Supprimer ${f.libelle}`} onClick={() => void supprimer(f)}><Icone nom="corbeille" taille={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.length === 0 && <p className="vide">Aucune fonctionnalité pilotée.</p>}
      </div>
    </>
  );
}

function FormulaireFonctionnalite({ fonctionnalite: f, surFermer }: { fonctionnalite: Fonctionnalite | null; surFermer: (message?: string) => void }) {
  const { api } = useSession();
  const [s, setS] = useState<Saisie>(f ? { code: f.code, libelle: f.libelle, description: f.description ?? '', actif: f.actif,
    android: f.android, ios: f.ios, web: f.web, versionMin: f.versionMin ?? '', pourcentage: String(f.pourcentage) } : VIDE);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  const coche = (k: 'android' | 'ios' | 'web', libelle: string) => (
    <label className="case"><input type="checkbox" checked={s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} />{libelle}</label>
  );

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    const e = verifierFonctionnalite(s, !f);
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    const corps = { code: f ? f.code : s.code, libelle: s.libelle.trim(), description: s.description.trim() || null, actif: s.actif,
      android: s.android, ios: s.ios, web: s.web, versionMin: s.versionMin.trim() || null, pourcentage: Number(s.pourcentage), version: f?.version ?? null };
    const rep = f
      ? await api.client.PUT('/application/fonctionnalites/{code}', { params: { path: { code: f.code } }, body: corps })
      : await api.client.POST('/application/fonctionnalites', { body: corps });
    if (rep.error) { setErreurs(erreursParChamp(rep.error as Probleme)); setErreur(messageErreur(rep.error as Probleme)); return; }
    surFermer(f ? 'Fonctionnalité modifiée. Elle s\'applique à la prochaine ouverture de l\'application.' : 'Fonctionnalité créée.');
  }

  return (
    <form className="carte" onSubmit={enregistrer} noValidate aria-label={f ? 'Modifier la fonctionnalité' : 'Nouvelle fonctionnalité'}>
      <h2 className="titre-carte">{f ? 'Modifier la fonctionnalité' : 'Nouvelle fonctionnalité'}</h2>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="grille">
        <Champ libelle="Code" obligatoire value={s.code} onChange={maj('code')} erreur={erreurs.code} disabled={!!f} maxLength={40}
          aide="Utilisé dans le code de l'application ; non modifiable." />
        <Champ libelle="Libellé" obligatoire value={s.libelle} onChange={maj('libelle')} erreur={erreurs.libelle} maxLength={80} />
        <Champ libelle="Description" value={s.description} onChange={maj('description')} maxLength={300} large />
        <Liste libelle="Statut" value={s.actif ? 'ACTIF' : 'INACTIF'} onChange={(e) => setS({ ...s, actif: e.target.value === 'ACTIF' })}>
          <option value="ACTIF">Activée</option><option value="INACTIF">Désactivée</option>
        </Liste>
        <Champ libelle="Version minimale" value={s.versionMin} onChange={maj('versionMin')} erreur={erreurs.versionMin} placeholder="1.2.0"
          aide="Vide : toutes les versions." />
        <Champ libelle="Part des téléphones (%)" inputMode="numeric" obligatoire value={s.pourcentage} onChange={maj('pourcentage')} erreur={erreurs.pourcentage}
          aide="100 : tout le monde. 10 : déploiement progressif." />
        <fieldset className="champ">
          <legend>Plateformes</legend>
          {coche('android', 'Android')}{coche('ios', 'iOS')}{coche('web', 'Web')}
          {erreurs.plateformes && <span className="erreur-champ">{erreurs.plateformes}</span>}
        </fieldset>
      </div>
      <div className="actions">
        <button type="button" className="bouton secondaire" onClick={() => surFermer()}>Annuler</button>
        <button type="submit" className="bouton principal">Enregistrer</button>
      </div>
    </form>
  );
}

type Derniere = { numero: number; page: string };
type Champs = { buildMinimum: string; buildConseille: string; lien: string };
const versChamps = (p?: components['schemas']['SeuilsPlateforme']): Champs =>
  ({ buildMinimum: p?.buildMinimum?.toString() ?? '', buildConseille: p?.buildConseille?.toString() ?? '', lien: p?.lien ?? '' });

export function verifierSeuils(c: Champs): Record<string, string> {
  const e: Record<string, string> = {};
  if (c.buildMinimum && !/^\d+$/.test(c.buildMinimum)) e.buildMinimum = 'Nombre entier.';
  if (c.buildConseille && !/^\d+$/.test(c.buildConseille)) e.buildConseille = 'Nombre entier.';
  if (!e.buildMinimum && !e.buildConseille && c.buildMinimum && c.buildConseille && Number(c.buildConseille) < Number(c.buildMinimum)) {
    e.buildConseille = 'Au moins le build minimum.';
  }
  if (c.lien.trim() && !/^https:\/\/\S+$/.test(c.lien.trim())) e.lien = 'Adresse https://…';
  return e;
}

/** Seuils de mise à jour de l'application installée (changements natifs, hors mises à jour silencieuses). */
export function MisesAJour() {
  const { api } = useSession();
  const [android, setAndroid] = useState<Champs>(versChamps());
  const [ios, setIos] = useState<Champs>(versChamps());
  const [dernieres, setDernieres] = useState<{ android?: Derniere; ios?: Derniere }>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  function remplir(s: Seuils) {
    setAndroid(versChamps(s.android)); setIos(versChamps(s.ios));
    setDernieres({ android: s.android.derniere ?? undefined, ios: s.ios.derniere ?? undefined });
  }
  useEffect(() => { api.client.GET('/application/mises-a-jour').then(({ data }) => { if (data) remplir(data); }); }, [api]);

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const e: Record<string, string> = {};
    for (const [k, v] of Object.entries(verifierSeuils(android))) e[`android.${k}`] = v;
    for (const [k, v] of Object.entries(verifierSeuils(ios))) e[`ios.${k}`] = v;
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    const corps = (c: Champs) => ({ buildMinimum: c.buildMinimum ? Number(c.buildMinimum) : null,
      buildConseille: c.buildConseille ? Number(c.buildConseille) : null, lien: c.lien.trim() || null });
    setEnvoi(true);
    const { data, error } = await api.client.PUT('/application/mises-a-jour', { body: { android: corps(android), ios: corps(ios) } });
    setEnvoi(false);
    if (error) { setErreurs(erreursParChamp(error as Probleme)); setErreur(messageErreur(error as Probleme)); return; }
    remplir(data!);
    setSucces('Seuils enregistrés. Ils s\'appliquent à la prochaine ouverture de l\'application.');
  }

  const bloc = (nom: 'android' | 'ios', titre: string, c: Champs, set: (c: Champs) => void) => (
    <section className="carte">
      <h2 className="titre-carte">{titre}</h2>
      <p className="aide">{dernieres[nom]
        ? <>Dernière version publiée sur Expo : build {dernieres[nom]!.numero} (<a href={dernieres[nom]!.page} target="_blank" rel="noreferrer">page d'installation</a>).</>
        : 'Aucune version trouvée sur Expo (jeton absent du serveur, ou aucun build terminé).'}</p>
      <div className="grille">
        <Champ libelle={`Build minimum ${titre}`} inputMode="numeric" value={c.buildMinimum} onChange={(e) => set({ ...c, buildMinimum: e.target.value })}
          erreur={erreurs[`${nom}.buildMinimum`]} aide="En dessous : écran bloquant « Mettre à jour »." disabled={envoi} />
        <Champ libelle={`Build conseillé ${titre}`} inputMode="numeric" value={c.buildConseille} onChange={(e) => set({ ...c, buildConseille: e.target.value })}
          erreur={erreurs[`${nom}.buildConseille`]} aide="En dessous : bannière « Nouvelle version disponible »." disabled={envoi} />
        <Champ libelle={`Lien de téléchargement ${titre}`} value={c.lien} onChange={(e) => set({ ...c, lien: e.target.value })}
          erreur={erreurs[`${nom}.lien`]} placeholder="https://…" large disabled={envoi}
          aide="Vide (conseillé pendant les tests) : « Mettre à jour » ouvre la dernière version Expo, proposée dès qu'elle est plus récente que le téléphone." />
      </div>
    </section>
  );

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Mises à jour de l'application</h1>
          <p className="aide">Les écrans et corrections arrivent seuls, en silence, à chaque fusion sur main (mise à jour OTA). Ces seuils ne servent
            qu'après un changement natif qui exige d'installer un nouvel APK ou une nouvelle version iOS. Sans lien, la dernière version
            publiée sur Expo est proposée automatiquement.</p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        {bloc('android', 'Android', android, setAndroid)}
        {bloc('ios', 'iOS', ios, setIos)}
        <div className="actions"><button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </form>
    </>
  );
}
