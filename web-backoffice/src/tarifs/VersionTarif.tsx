import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { PERMISSIONS_CATALOGUE, peut, useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { BadgeVersion } from './TarifsListe';
import {
  ENERGIES, fractionVersPourcent, lignesModele, lireModeleRc, montantFcfa, pourcentVersFraction, trier, type PlageRc, type Refus,
} from './modeleRc';

type Version = components['schemas']['VersionTarif'];
type Regle = components['schemas']['RegleGarantie'];
type Frais = components['schemas']['FraisTarif'];
type Controle = components['schemas']['ControleTarif'];
type TrancheMoto = components['schemas']['TrancheMoto'];
type Onglet = 'rc' | 'moto' | 'regles' | 'frais' | 'controle';

const ENGINS: [TrancheMoto['engin'], string][] = [['MOTO', 'Moto, scooter'], ['TRIPORTEUR', 'Triporteur']];
/** Tranches par engin puis cylindrée croissante. */
export const trierMoto = (t: readonly TrancheMoto[]) =>
  [...t].sort((x, y) => x.engin.localeCompare(y.engin) || x.de - y.de);

const METHODES: [Regle['methode'], string][] = [
  ['POURCENT_VALEUR_DECLAREE', '% de la valeur déclarée'], ['POURCENT_VALEUR_NEUVE', '% de la valeur à neuf'],
  ['PLAGES_PUISSANCE', 'Montant selon la puissance'], ['POURCENT_CAPITAL_PLAFONNE', '% d\'un capital plafonné'], ['MONTANT_FIXE', 'Montant fixe'],
];

/** « 1-10 : 15000 ; 11-15 : 25000 ; 16- : 35000 » ↔ plages d'une règle. */
export function lirePlagesTexte(texte: string): Regle['plages'] | null {
  const morceaux = texte.split(';').map((m) => m.trim()).filter(Boolean);
  const plages: NonNullable<Regle['plages']> = [];
  for (const m of morceaux) {
    const r = /^(\d+)\s*-\s*(\d*)\s*:\s*(\d[\d\s]*)$/.exec(m);
    if (!r) return null;
    plages.push({ de: Number(r[1]), a: r[2] ? Number(r[2]) : null, montant: Number(r[3].replace(/\s/g, '')) });
  }
  return plages.length ? plages : null;
}
export const ecrirePlagesTexte = (p: Regle['plages']) => (p ?? []).map((x) => `${x.de}-${x.a ?? ''} : ${x.montant}`).join(' ; ');

/** Brouillon ou version d'un tarif : barème RC, autres garanties, taxes et frais, contrôle et publication. */
export function VersionTarif() {
  const { id } = useParams();
  const { api, etat } = useSession();
  const navigate = useNavigate();
  const [version, setVersion] = useState<Version | null>(null);
  const [nom, setNom] = useState('');
  const [rc, setRc] = useState<PlageRc[]>([]);
  const [regles, setRegles] = useState<Regle[]>([]);
  const [frais, setFrais] = useState<Frais[]>([]);
  const [moto, setMoto] = useState<TrancheMoto[]>([]);
  const [commentaire, setCommentaire] = useState('');
  const [modifie, setModifie] = useState(false);
  const [onglet, setOnglet] = useState<Onglet>('rc');
  const [erreur, setErreur] = useState<{ texte: string; details: string[] } | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [introuvable, setIntrouvable] = useState(false);

  function remplir(v: Version) {
    setVersion(v);
    setRc(trier(v.rc));
    setRegles(v.regles);
    setFrais([...v.frais].sort((a, b) => a.ordre - b.ordre));
    setMoto(trierMoto(v.rcMoto ?? []));
    setCommentaire(v.commentaire ?? '');
    setModifie(false);
  }

  useEffect(() => {
    api.client.GET('/tarifs/versions/{id}', { params: { path: { id: id! } } }).then(({ data }) => {
      if (!data) { setIntrouvable(true); return; }
      remplir(data);
      api.client.GET('/catalogue/compagnies/{code}', { params: { path: { code: data.compagnie } } }).then((r) => setNom(r.data?.nom ?? data.compagnie));
    });
  }, [api, id]);

  if (introuvable) return <><h1 className="titre-page">Version introuvable</h1><p className="aide"><Link to="/tarifs">Revenir aux tarifs</Link></p></>;
  if (!version) return <p className="aide" aria-busy="true">Chargement…</p>;

  const modifiable = version.statut === 'BROUILLON' && etat.statut === 'connecte' && peut(etat.moi, PERMISSIONS_CATALOGUE.produits);
  const changer = <T,>(f: (v: T) => void) => (v: T) => { f(v); setModifie(true); setSucces(null); };

  async function enregistrer() {
    setErreur(null); setSucces(null); setEnvoi(true);
    const { data, error } = await api.client.PUT('/tarifs/versions/{id}', {
      params: { path: { id: id! } },
      body: { commentaire: commentaire.trim() || null, rc, regles, frais: frais.map((f, i) => ({ ...f, ordre: i + 1 })), rcMoto: moto, version: version!.version },
    });
    setEnvoi(false);
    if (error) {
      const p = error as Probleme;
      setErreur({ texte: messageErreur(p), details: (p.erreurs ?? []).map((e) => `${libelleChamp(e.champ)} : ${e.message}`) });
      return false;
    }
    remplir(data!);
    setSucces('Brouillon enregistré. Relancez la simulation de contrôle avant de publier.');
    return true;
  }

  async function abandonner() {
    const { error } = await api.client.DELETE('/tarifs/versions/{id}', { params: { path: { id: id! } } });
    if (error) { setErreur({ texte: messageErreur(error as Probleme), details: [] }); return; }
    navigate(`/tarifs/${version!.compagnie}`);
  }

  return (
    <>
      <Link to={`/tarifs/${version.compagnie}`} className="retour"><Icone nom="retour" taille={18} />Tarifs · {nom}</Link>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">{nom} · version n° {version.numero}</h1>
          <p className="aide"><BadgeVersion statut={version.statut} />{version.publieLe && <> · publiée le {dateCourte(version.publieLe)}{version.publiePar && ` par ${version.publiePar}`}</>}</p>
        </div>
        {modifiable && (
          <div className="actions">
            <button type="button" className="bouton secondaire" onClick={() => void abandonner()}>Abandonner</button>
            <button type="button" className="bouton principal" disabled={!modifie || envoi} onClick={() => void enregistrer()}>{envoi ? 'Enregistrement…' : 'Enregistrer le brouillon'}</button>
          </div>
        )}
      </div>
      {erreur && <Alerte>{erreur.texte}{erreur.details.length > 0 && <ul>{erreur.details.slice(0, 20).map((d) => <li key={d}>{d}</li>)}</ul>}</Alerte>}
      {succes && <Alerte type="succes">{succes}</Alerte>}
      {modifiable && (
        <label className="champ commentaire-version">Commentaire
          <input value={commentaire} maxLength={500} onChange={(e) => changer(setCommentaire)(e.target.value)} placeholder="Ex. hausse de la RC au 1er janvier" />
        </label>
      )}
      <div role="tablist" aria-label="Contenu du tarif" className="segments onglets">
        {([['rc', 'Barème RC par puissance (CV)'], ['moto', 'Barème RC par cylindrée (cm³)'], ['regles', 'Autres garanties'], ['frais', 'Taxes et frais'], ['controle', 'Contrôle et publication']] as const).map(([o, l]) => (
          <button key={o} type="button" role="tab" aria-selected={onglet === o} aria-pressed={onglet === o} onClick={() => setOnglet(o)}>{l}</button>
        ))}
      </div>
      {onglet === 'rc' && <BaremeRc plages={rc} modifiable={modifiable} surChange={changer(setRc)} />}
      {onglet === 'moto' && <BaremeMoto tranches={moto} modifiable={modifiable} surChange={changer(setMoto)} />}
      {onglet === 'regles' && <ReglesGaranties regles={regles} modifiable={modifiable} surChange={changer(setRegles)} />}
      {onglet === 'frais' && <TaxesFrais frais={frais} modifiable={modifiable} surChange={changer(setFrais)} />}
      {onglet === 'controle' && <ControlePublication version={version} modifie={modifie} modifiable={modifiable} surPublie={remplir} />}
    </>
  );
}

function libelleChamp(champ: string) {
  const r = /^(rc|rcMoto|regles|frais)\[(\d+)\]$/.exec(champ);
  if (!r) return champ;
  const nature = { rc: 'Barème RC par puissance, plage', rcMoto: 'Barème RC par cylindrée, tranche', regles: 'Autres garanties, règle', frais: 'Taxes et frais, ligne' }[r[1] as 'rc'];
  return `${nature} ${Number(r[2]) + 1}`;
}

// ---------- Barème RC par puissance (CV) : CAT1 à CAT4 ----------

/** Les motos (CAT5) ont leur propre barème par cylindrée. */
const CATEGORIES_CV = ['CAT1', 'CAT2', 'CAT3', 'CAT4'];

function BaremeRc({ plages, modifiable, surChange }: { plages: PlageRc[]; modifiable: boolean; surChange: (p: PlageRc[]) => void }) {
  const [refus, setRefus] = useState<Refus[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  async function importer(f: File) {
    setRefus([]); setMessage(null);
    try {
      const lignes = await readSheet(f);
      const { plages: lues, refus: r } = lireModeleRc(lignes as unknown[][]);
      setRefus(r);
      if (r.length === 0) { surChange(trier(lues)); setMessage(`${lues.length} plages importées. Enregistrez le brouillon puis lancez le contrôle.`); }
    } catch {
      setRefus([{ ligne: 0, message: 'Fichier illisible : utilisez le modèle Excel (.xlsx).' }]);
    }
    if (fichier.current) fichier.current.value = '';
  }

  const maj = (i: number, champ: keyof PlageRc, valeur: unknown) => surChange(plages.map((p, j) => (j === i ? { ...p, [champ]: valeur } : p)));
  return (
    <section className="carte large" aria-label="Barème RC par puissance (CV)">
      <div className="ligne-actions">
        <button type="button" className="bouton secondaire petit" onClick={() => void writeXlsxFile(lignesModele(plages)).toFile('modele-bareme-rc-walloo24.xlsx')}>
          <Icone nom="envoi" taille={18} />Télécharger le modèle Excel
        </button>
        {modifiable && (
          <label className="bouton secondaire petit">
            Importer un fichier Excel
            <input ref={fichier} type="file" accept=".xlsx" className="visuellement-cache" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importer(f); }} />
          </label>
        )}
        {modifiable && <button type="button" className="bouton secondaire petit" onClick={() => surChange([...plages, { categorie: 'CAT1', energie: 'ESSENCE', remorque: false, de: 1, a: 50, montant: 1 }])}><Icone nom="plus" taille={18} />Ajouter une plage</button>}
      </div>
      {message && <Alerte type="succes">{message}</Alerte>}
      {refus.length > 0 && <Alerte>Import refusé : {refus.length} ligne{refus.length > 1 ? 's' : ''} à corriger.<ul>{refus.slice(0, 20).map((r) => <li key={r.ligne + r.message}>Ligne {r.ligne} : {r.message}</li>)}</ul></Alerte>}
      <div className="tableau-cadre">
        <table className="tableau compact">
          <thead><tr><th scope="col">Catégorie</th><th scope="col">Énergie</th><th scope="col">Remorque</th><th scope="col">De (CV)</th><th scope="col">À (CV)</th><th scope="col" className="droite">Prime annuelle (FCFA)</th>{modifiable && <th scope="col"><span className="visuellement-cache">Supprimer</span></th>}</tr></thead>
          <tbody>
            {plages.map((p, i) => (
              <tr key={i}>
                <td>{modifiable ? <select aria-label={`Catégorie, plage ${i + 1}`} value={p.categorie} onChange={(e) => maj(i, 'categorie', e.target.value)}>{CATEGORIES_CV.map((c) => <option key={c}>{c}</option>)}</select> : p.categorie}</td>
                <td>{modifiable ? <select aria-label={`Énergie, plage ${i + 1}`} value={p.energie} onChange={(e) => maj(i, 'energie', e.target.value)}>{ENERGIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : ENERGIES.find(([v]) => v === p.energie)?.[1]}</td>
                <td>{modifiable ? <input type="checkbox" aria-label={`Remorque, plage ${i + 1}`} checked={p.remorque} onChange={(e) => maj(i, 'remorque', e.target.checked)} /> : p.remorque ? 'Oui' : 'Non'}</td>
                <td>{modifiable ? <input className="nombre" inputMode="numeric" aria-label={`De, plage ${i + 1}`} value={p.de} onChange={(e) => maj(i, 'de', Number(e.target.value) || 0)} /> : p.de}</td>
                <td>{modifiable ? <input className="nombre" inputMode="numeric" aria-label={`À, plage ${i + 1}`} value={p.a} onChange={(e) => maj(i, 'a', Number(e.target.value) || 0)} /> : p.a}</td>
                <td className="droite chiffres">{modifiable ? <input className="nombre large" inputMode="numeric" aria-label={`Prime, plage ${i + 1}`} value={p.montant} onChange={(e) => maj(i, 'montant', Number(e.target.value.replace(/\s/g, '')) || 0)} /> : p.montant.toLocaleString('fr-FR')}</td>
                {modifiable && <td><button type="button" className="bouton secondaire petit" aria-label={`Supprimer la plage ${i + 1}`} onClick={() => surChange(plages.filter((_, j) => j !== i))}><Icone nom="corbeille" taille={16} /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {plages.length === 0 && <p className="vide">Barème vide : importez le modèle Excel rempli.</p>}
      </div>
    </section>
  );
}

// ---------- Barème RC par cylindrée (cm³) : CAT5 ----------

/**
 * RC moto (catégorie 5) : prime annuelle par engin et tranche de cylindrée (cm³). Pour chaque engin,
 * les tranches partent de 1 cm³, se suivent sans trou et la dernière est sans limite (« À » vide).
 */
function BaremeMoto({ tranches, modifiable, surChange }: { tranches: TrancheMoto[]; modifiable: boolean; surChange: (t: TrancheMoto[]) => void }) {
  const maj = (i: number, champ: keyof TrancheMoto, valeur: unknown) => surChange(tranches.map((t, j) => (j === i ? { ...t, [champ]: valeur } : t)));
  const ajouter = (engin: TrancheMoto['engin']) => {
    const memes = tranches.filter((t) => t.engin === engin);
    const derniere = memes[memes.length - 1];
    const de = derniere ? (derniere.a ?? derniere.de) + 1 : 1;
    surChange(trierMoto([...tranches, { engin, de, a: null, montant: 1 }]));
  };
  return (
    <section className="carte large" aria-label="Barème RC par cylindrée (cm³)">
      <p className="aide">Prime annuelle de la responsabilité civile des motos, scooters et triporteurs (catégorie 5), selon la cylindrée inscrite sur la carte grise. Pour chaque engin : tranches de 1 cm³ à la dernière, sans trou ; « À » vide = sans limite. Sans tranche, la compagnie n'assure pas les motos.</p>
      {modifiable && (
        <div className="ligne-actions">
          {ENGINS.map(([e, l]) => <button key={e} type="button" className="bouton secondaire petit" onClick={() => ajouter(e)}><Icone nom="plus" taille={18} />Tranche {l.toLowerCase()}</button>)}
        </div>
      )}
      <div className="tableau-cadre">
        <table className="tableau compact">
          <thead><tr><th scope="col">Engin</th><th scope="col">De (cm³)</th><th scope="col">À (cm³)</th><th scope="col" className="droite">Prime annuelle (FCFA)</th>{modifiable && <th scope="col"><span className="visuellement-cache">Supprimer</span></th>}</tr></thead>
          <tbody>
            {tranches.map((t, i) => (
              <tr key={i}>
                <td>{modifiable ? <select aria-label={`Engin, tranche ${i + 1}`} value={t.engin} onChange={(e) => maj(i, 'engin', e.target.value)}>{ENGINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : ENGINS.find(([v]) => v === t.engin)?.[1]}</td>
                <td>{modifiable ? <input className="nombre" inputMode="numeric" aria-label={`De, tranche ${i + 1}`} value={t.de} onChange={(e) => maj(i, 'de', Number(e.target.value) || 0)} /> : t.de}</td>
                <td>{modifiable
                  ? <input className="nombre" inputMode="numeric" aria-label={`À, tranche ${i + 1}`} placeholder="∞" title="Vide : sans limite" value={t.a ?? ''} onChange={(e) => maj(i, 'a', e.target.value.trim() === '' ? null : Number(e.target.value) || 0)} />
                  : t.a ?? 'sans limite'}</td>
                <td className="droite chiffres">{modifiable ? <input className="nombre large" inputMode="numeric" aria-label={`Prime, tranche ${i + 1}`} value={t.montant} onChange={(e) => maj(i, 'montant', Number(e.target.value.replace(/\s/g, '')) || 0)} /> : t.montant.toLocaleString('fr-FR')}</td>
                {modifiable && <td><button type="button" className="bouton secondaire petit" aria-label={`Supprimer la tranche ${i + 1}`} onClick={() => surChange(tranches.filter((_, j) => j !== i))}><Icone nom="corbeille" taille={16} /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
        {tranches.length === 0 && <p className="vide">Aucune tranche : cette compagnie n'assure pas les motos.</p>}
      </div>
    </section>
  );
}

// ---------- Autres garanties ----------

function ReglesGaranties({ regles, modifiable, surChange }: { regles: Regle[]; modifiable: boolean; surChange: (r: Regle[]) => void }) {
  const maj = (i: number, r: Regle) => surChange(regles.map((x, j) => (j === i ? r : x)));
  const triees = regles.map((r, i) => ({ r, i })).sort((a, b) => a.r.categorie.localeCompare(b.r.categorie) || a.r.garantie.localeCompare(b.r.garantie));
  return (
    <section className="carte large" aria-label="Autres garanties">
      <p className="aide">Taux en pourcentage (0,21 = 0,21 %), montants en FCFA par an. Sans règle, la garantie est « non disponible » pour la catégorie.</p>
      {modifiable && <div className="ligne-actions"><button type="button" className="bouton secondaire petit" onClick={() => surChange([...regles, { categorie: 'CAT1', garantie: 'VOL', methode: 'MONTANT_FIXE', montant: 0 }])}><Icone nom="plus" taille={18} />Ajouter une règle</button></div>}
      <div className="tableau-cadre">
        <table className="tableau compact">
          <thead><tr><th scope="col">Catégorie</th><th scope="col">Garantie</th><th scope="col">Méthode</th><th scope="col">Paramètres</th>{modifiable && <th scope="col"><span className="visuellement-cache">Supprimer</span></th>}</tr></thead>
          <tbody>
            {triees.map(({ r, i }) => (
              <tr key={i}>
                <td>{modifiable ? <select aria-label={`Catégorie, règle ${i + 1}`} value={r.categorie} onChange={(e) => maj(i, { ...r, categorie: e.target.value })}>{['CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'].map((c) => <option key={c}>{c}</option>)}</select> : r.categorie}</td>
                <td>{modifiable ? <input className="nombre" aria-label={`Garantie, règle ${i + 1}`} value={r.garantie} onChange={(e) => maj(i, { ...r, garantie: e.target.value.toUpperCase() })} /> : <span className="code">{r.garantie}</span>}</td>
                <td>{modifiable ? <select aria-label={`Méthode, règle ${i + 1}`} value={r.methode} onChange={(e) => maj(i, { categorie: r.categorie, garantie: r.garantie, methode: e.target.value as Regle['methode'] })}>{METHODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : METHODES.find(([v]) => v === r.methode)?.[1]}</td>
                <td><ParametresRegle regle={r} modifiable={modifiable} numero={i + 1} surChange={(n) => maj(i, n)} /></td>
                {modifiable && <td><button type="button" className="bouton secondaire petit" aria-label={`Supprimer la règle ${i + 1}`} onClick={() => surChange(regles.filter((_, j) => j !== i))}><Icone nom="corbeille" taille={16} /></button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ParametresRegle({ regle, modifiable, numero, surChange }: { regle: Regle; modifiable: boolean; numero: number; surChange: (r: Regle) => void }) {
  const [plages, setPlages] = useState(ecrirePlagesTexte(regle.plages));
  const montant = (champ: 'minimum' | 'maximum' | 'plafond' | 'montant', libelle: string) => (
    <label className="parametre">{libelle}
      {modifiable ? <input className="nombre large" inputMode="numeric" value={regle[champ] ?? ''} onChange={(e) => {
        const t = e.target.value.replace(/\s/g, '');
        surChange({ ...regle, [champ]: t === '' ? null : Number(t) });
      }} /> : <strong>{montantFcfa(regle[champ] as number | null | undefined)}</strong>}
    </label>
  );
  const taux = (champ: 'taux' | 'partValeurDeclaree', libelle: string) => (
    <label className="parametre">{libelle} (%)
      {modifiable ? <input className="nombre" inputMode="decimal" defaultValue={fractionVersPourcent(regle[champ])} onBlur={(e) => {
        const f = pourcentVersFraction(e.target.value);
        if (f !== null) surChange({ ...regle, [champ]: f });
      }} /> : <strong>{fractionVersPourcent(regle[champ])} %</strong>}
    </label>
  );
  switch (regle.methode) {
    case 'POURCENT_VALEUR_DECLAREE':
    case 'POURCENT_VALEUR_NEUVE':
      return <div className="parametres">{taux('taux', 'Taux')}{montant('minimum', 'Minimum')}{montant('maximum', 'Maximum')}</div>;
    case 'POURCENT_CAPITAL_PLAFONNE':
      return <div className="parametres">{taux('taux', 'Taux')}{montant('plafond', 'Plafond')}{taux('partValeurDeclaree', 'Part de la valeur déclarée')}</div>;
    case 'MONTANT_FIXE':
      return <div className="parametres">{montant('montant', 'Montant')}</div>;
    default:
      return modifiable ? (
        <label className="parametre large">Plages (CV : montant)
          <input aria-label={`Plages, règle ${numero}`} value={plages} placeholder="1-10 : 15000 ; 11-15 : 25000 ; 16- : 35000" onChange={(e) => {
            setPlages(e.target.value);
            const p = lirePlagesTexte(e.target.value);
            if (p) surChange({ ...regle, plages: p });
          }} />
        </label>
      ) : <span>{ecrirePlagesTexte(regle.plages)}</span>;
  }
}

// ---------- Taxes et frais ----------

function TaxesFrais({ frais, modifiable, surChange }: { frais: Frais[]; modifiable: boolean; surChange: (f: Frais[]) => void }) {
  const maj = (i: number, f: Frais) => surChange(frais.map((x, j) => (j === i ? f : x)));
  const deplacer = (i: number, d: -1 | 1) => { const l = [...frais]; [l[i], l[i + d]] = [l[i + d], l[i]]; surChange(l); };
  return (
    <section className="carte large" aria-label="Taxes et frais">
      <p className="aide">Calculés dans cet ordre. Base d'un taux : RC (prime RC), GARANTIES (total des garanties) ou CUMUL (garanties et frais précédents). Ex. coût de police 15 000, taxe 10 % du cumul, FGA 2,5 % de la RC.</p>
      {modifiable && <div className="ligne-actions"><button type="button" className="bouton secondaire petit" onClick={() => surChange([...frais, { ordre: frais.length + 1, code: '', libelle: '', type: 'MONTANT', tauxPourcent: null, base: null, montant: 0 }])}><Icone nom="plus" taille={18} />Ajouter un frais</button></div>}
      <div className="tableau-cadre">
        <table className="tableau compact">
          <thead><tr><th scope="col">Ordre</th><th scope="col">Code</th><th scope="col">Libellé</th><th scope="col">Type</th><th scope="col">Valeur</th>{modifiable && <th scope="col"><span className="visuellement-cache">Actions</span></th>}</tr></thead>
          <tbody>
            {frais.map((f, i) => (
              <tr key={i}>
                <td className="chiffres">{i + 1}</td>
                <td>{modifiable ? <input className="nombre large" aria-label={`Code, frais ${i + 1}`} value={f.code} onChange={(e) => maj(i, { ...f, code: e.target.value.toUpperCase() })} /> : <span className="code">{f.code}</span>}</td>
                <td>{modifiable ? <input aria-label={`Libellé, frais ${i + 1}`} value={f.libelle} onChange={(e) => maj(i, { ...f, libelle: e.target.value })} /> : f.libelle}</td>
                <td>{modifiable ? (
                  <select aria-label={`Type, frais ${i + 1}`} value={f.type} onChange={(e) => maj(i, e.target.value === 'TAUX'
                    ? { ...f, type: 'TAUX', montant: null, tauxPourcent: '0', base: 'CUMUL' } : { ...f, type: 'MONTANT', montant: 0, tauxPourcent: null, base: null })}>
                    <option value="MONTANT">Montant fixe</option><option value="TAUX">Taux</option>
                  </select>) : f.type === 'TAUX' ? 'Taux' : 'Montant fixe'}</td>
                <td>{f.type === 'TAUX' ? (
                  <span className="parametres">
                    {modifiable ? <input className="nombre" inputMode="decimal" aria-label={`Taux en %, frais ${i + 1}`} value={(f.tauxPourcent ?? '').replace('.', ',')} onChange={(e) => maj(i, { ...f, tauxPourcent: e.target.value.replace(',', '.') })} /> : <strong>{(f.tauxPourcent ?? '').replace('.', ',')}</strong>} % de
                    {modifiable ? <select aria-label={`Base, frais ${i + 1}`} value={f.base ?? 'CUMUL'} onChange={(e) => maj(i, { ...f, base: e.target.value as Frais['base'] })}><option>RC</option><option>GARANTIES</option><option>CUMUL</option></select> : <strong>{f.base}</strong>}
                  </span>
                ) : modifiable ? <input className="nombre large" inputMode="numeric" aria-label={`Montant, frais ${i + 1}`} value={f.montant ?? 0} onChange={(e) => maj(i, { ...f, montant: Number(e.target.value.replace(/\s/g, '')) || 0 })} /> : montantFcfa(f.montant)}</td>
                {modifiable && (
                  <td className="actions-ligne">
                    <button type="button" className="bouton secondaire petit" aria-label={`Monter le frais ${i + 1}`} disabled={i === 0} onClick={() => deplacer(i, -1)}>↑</button>
                    <button type="button" className="bouton secondaire petit" aria-label={`Descendre le frais ${i + 1}`} disabled={i === frais.length - 1} onClick={() => deplacer(i, 1)}>↓</button>
                    <button type="button" className="bouton secondaire petit" aria-label={`Supprimer le frais ${i + 1}`} onClick={() => surChange(frais.filter((_, j) => j !== i))}><Icone nom="corbeille" taille={16} /></button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Contrôle et publication ----------

function ControlePublication({ version, modifie, modifiable, surPublie }: { version: Version; modifie: boolean; modifiable: boolean; surPublie: (v: Version) => void }) {
  const { api } = useSession();
  const [controle, setControle] = useState<Controle | null>(version.controle ?? null);
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  if (version.statut !== 'BROUILLON') {
    const d = version.differences;
    return (
      <section className="carte large">
        <h2 className="titre-carte">Changements publiés</h2>
        {d ? <><p>Plages RC (Auto et moto) : {d.rc} · règles : {d.regles} · frais : {d.frais}</p>{d.details.length > 0 && <ul className="liste-puces">{d.details.map((x) => <li key={x}>{x}</li>)}</ul>}</> : <p className="aide">Aucun résumé.</p>}
      </section>
    );
  }

  async function controler() {
    setErreur(null); setEnvoi(true);
    const { data, error } = await api.client.POST('/tarifs/versions/{id}/controle', { params: { path: { id: version.id } } });
    setEnvoi(false);
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setControle(data!); setConfirme(false);
  }

  async function publier() {
    setErreur(null); setEnvoi(true);
    const { data, error } = await api.client.POST('/tarifs/versions/{id}/publication', {
      params: { path: { id: version.id } }, body: { confirmerEcart: confirme, version: version.version },
    });
    setEnvoi(false);
    if (error) { setErreur((error as Probleme).detail ?? messageErreur(error as Probleme)); return; }
    surPublie(data!);
  }

  const publiable = !!controle && controle.bloquants.length === 0 && !modifie && (!controle.confirmationRequise || confirme);
  return (
    <section className="carte large" aria-label="Contrôle et publication">
      <p className="aide">La simulation de contrôle vérifie les barèmes (plages de 1 à 50 CV sans trou ni chevauchement, toutes les énergies ; tranches moto de 1 cm³ à « sans limite ») et compare les primes de véhicules et de motos tests à la version publiée. Au-delà de 10 % d'écart, une confirmation est demandée.</p>
      {modifie && <Alerte>Enregistrez le brouillon avant de lancer le contrôle.</Alerte>}
      {modifiable && <div className="ligne-actions"><button type="button" className="bouton secondaire" disabled={modifie || envoi} onClick={() => void controler()}>Lancer la simulation de contrôle</button></div>}
      {erreur && <Alerte>{erreur}</Alerte>}
      {controle && (
        <>
          {controle.bloquants.length > 0
            ? <Alerte>{controle.bloquants.length} anomalie{controle.bloquants.length > 1 ? 's' : ''} bloquent la publication :<ul>{controle.bloquants.slice(0, 30).map((b) => <li key={b}>{b}</li>)}</ul></Alerte>
            : <Alerte type="succes">Aucune anomalie.{controle.ecartMaxPourcent !== null && controle.ecartMaxPourcent !== undefined && ` Écart maximal : ${String(controle.ecartMaxPourcent).replace('.', ',')} %.`}</Alerte>}
          {controle.comparaisons.length > 0 && (
            <div className="tableau-cadre">
              <table className="tableau compact">
                <thead><tr><th scope="col">Catégorie</th><th scope="col">Véhicule test</th><th scope="col" className="droite">Prime publiée</th><th scope="col" className="droite">Nouvelle prime</th><th scope="col" className="droite">Écart</th></tr></thead>
                <tbody>
                  {controle.comparaisons.map((c) => (
                    <tr key={c.categorie + c.vehicule}>
                      <td>{c.categorie}</td><td>{c.vehicule}</td>
                      <td className="droite chiffres">{montantFcfa(c.primeActuelle)}</td>
                      <td className="droite chiffres">{montantFcfa(c.primeNouvelle)}</td>
                      <td className={Math.abs(c.ecartPourcent ?? 0) > 10 ? 'droite chiffres ecart-fort' : 'droite chiffres'}>
                        {c.ecart === null || c.ecart === undefined ? '—' : `${c.ecart > 0 ? '+' : ''}${c.ecart.toLocaleString('fr-FR')} (${String(c.ecartPourcent).replace('.', ',')} %)`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {modifiable && controle.bloquants.length === 0 && (
            <>
              {controle.confirmationRequise && (
                <label className="case"><input type="checkbox" checked={confirme} onChange={(e) => setConfirme(e.target.checked)} />
                  <span>Je confirme un écart de prime de {String(controle.ecartMaxPourcent).replace('.', ',')} % par rapport à la version publiée.</span></label>
              )}
              <div className="actions"><button type="button" className="bouton principal" disabled={!publiable || envoi} onClick={() => void publier()}>Publier la version n° {version.numero}</button></div>
            </>
          )}
        </>
      )}
    </section>
  );
}
