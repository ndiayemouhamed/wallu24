import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '../api/schema';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte, Champ, Liste } from '../commun/composants';
import { dateCourte } from '../commun/saisie';
import { useChargement } from '../commun/useListe';

type CodePromo = components['schemas']['CodePromo'];
type Saisie = { code: string; libelle: string; pourcentage: string; debut: string; fin: string; max: string; actif: boolean };
const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
const VIDE = (): Saisie => ({ code: '', libelle: '', pourcentage: '10', debut: aujourdhui(), fin: aujourdhui(), max: '', actif: true });

export function verifierCode(s: Saisie): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^[A-Za-z0-9-]{3,30}$/.test(s.code.trim())) e.code = '3 à 30 lettres, chiffres ou tirets.';
  if (!s.libelle.trim()) e.libelle = 'Obligatoire.';
  if (!/^\d{1,3}$/.test(s.pourcentage) || Number(s.pourcentage) < 1 || Number(s.pourcentage) > 100) e.pourcentage = 'De 1 à 100.';
  if (!s.debut) e.debut = 'Obligatoire.';
  if (!s.fin) e.fin = 'Obligatoire.';
  else if (s.debut && s.fin < s.debut) e.fin = 'Au plus tôt le jour de début.';
  if (s.max && (!/^\d+$/.test(s.max) || Number(s.max) < 1)) e.max = 'Nombre entier, ou vide pour ne pas plafonner.';
  return e;
}

/**
 * Codes promo (décisions du 02/12/2026) : un pourcentage des frais d'opération de Walloo24, valable
 * entre deux dates, une utilisation par client, plafond total facultatif, pas de cumul. Et la récompense
 * du parrainage.
 */
export function CodesPromo() {
  const { api } = useSession();
  const { donnees, chargement, recharger } = useChargement(async () => (await api.client.GET('/contenus/codes-promo')).data, 'codes-promo');
  const [edition, setEdition] = useState<CodePromo | 'nouveau' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Codes promo</h1>
          <p className="aide">Réduction en % des frais d'opération de Walloo24 (jamais de la prime). Une fois par client, un seul code par paiement : le plus avantageux.</p>
        </div>
        {edition === null && <button type="button" className="bouton principal" onClick={() => { setMessage(null); setEdition('nouveau'); }}><Icone nom="plus" />Nouveau code</button>}
      </div>
      {message && <Alerte type="succes">{message}</Alerte>}
      {edition !== null && <Formulaire code={edition === 'nouveau' ? null : edition}
        surFermer={(texte) => { setEdition(null); if (texte) { setMessage(texte); recharger(); } }} />}
      <div className="tableau-cadre" aria-busy={chargement}>
        <table className="tableau">
          <thead><tr><th scope="col">Code</th><th scope="col">Réduction</th><th scope="col">Période</th><th scope="col">Utilisations</th><th scope="col">Statut</th><th scope="col"><span className="visuellement-cache">Actions</span></th></tr></thead>
          <tbody>
            {donnees?.map((c) => (
              <tr key={c.code}>
                <td><span className="double">{c.code}<small>{c.libelle}</small></span></td>
                <td className="chiffres">-{c.pourcentage} %</td>
                <td>{dateCourte(c.debut)} → {dateCourte(c.fin)}</td>
                <td className="chiffres">{c.utilisations}{c.maxUtilisations ? ` / ${c.maxUtilisations}` : ''}<small className="aide"> ({c.ajouts} ajouts)</small></td>
                <td>{!c.actif ? <span className="badge inactif">Désactivé</span> : c.fin < aujourdhui() ? <span className="badge inactif">Expiré</span>
                  : c.debut > aujourdhui() ? <span className="badge brouillon">Programmé</span>
                  : c.maxUtilisations && c.utilisations >= c.maxUtilisations ? <span className="badge inactif">Épuisé</span>
                  : <span className="badge actif">En cours</span>}</td>
                <td className="actions-ligne">
                  <button type="button" className="bouton secondaire petit" onClick={() => { setMessage(null); setEdition(c); }}>Modifier</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {donnees && donnees.length === 0 && <p className="vide">Aucun code promo.</p>}
      </div>
      <ReglagesParrainage />
    </>
  );
}

function Formulaire({ code, surFermer }: { code: CodePromo | null; surFermer: (message?: string) => void }) {
  const { api } = useSession();
  const [s, setS] = useState<Saisie>(code ? { code: code.code, libelle: code.libelle, pourcentage: String(code.pourcentage), debut: code.debut, fin: code.fin,
    max: code.maxUtilisations ? String(code.maxUtilisations) : '', actif: code.actif } : VIDE());
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof Saisie) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null);
    const e = verifierCode(s);
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    const corps = { code: s.code.trim().toUpperCase(), libelle: s.libelle.trim(), pourcentage: Number(s.pourcentage), debut: s.debut, fin: s.fin,
      maxUtilisations: s.max ? Number(s.max) : null, actif: s.actif, version: code?.version };
    const rep = code
      ? await api.client.PUT('/contenus/codes-promo/{code}', { params: { path: { code: code.code } }, body: corps })
      : await api.client.POST('/contenus/codes-promo', { body: corps });
    if (rep.error) { setErreurs(erreursParChamp(rep.error as Probleme)); setErreur(messageErreur(rep.error as Probleme)); return; }
    surFermer(code ? 'Code modifié.' : `Code ${corps.code} créé.`);
  }

  return (
    <form className="carte" onSubmit={enregistrer} noValidate aria-label={code ? 'Modifier le code' : 'Nouveau code'}>
      <h2 className="titre-carte">{code ? `Modifier ${code.code}` : 'Nouveau code promo'}</h2>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="grille">
        <Champ libelle="Code" obligatoire value={s.code} onChange={(e) => setS({ ...s, code: e.target.value.toUpperCase() })} erreur={erreurs.code} maxLength={30}
          disabled={!!code} aide="Ce que le client tape, ex. TABASKI2026" />
        <Champ libelle="Libellé" obligatoire value={s.libelle} onChange={maj('libelle')} erreur={erreurs.libelle} maxLength={80} aide="Pour vous y retrouver" />
        <Champ libelle="Réduction (%)" inputMode="numeric" obligatoire value={s.pourcentage} onChange={maj('pourcentage')} erreur={erreurs.pourcentage} aide="Des frais d'opération" />
        <Champ libelle="Du" type="date" obligatoire value={s.debut} onChange={maj('debut')} erreur={erreurs.debut} />
        <Champ libelle="Au" type="date" obligatoire value={s.fin} onChange={maj('fin')} erreur={erreurs.fin} />
        <Champ libelle="Utilisations au plus" inputMode="numeric" value={s.max} onChange={maj('max')} erreur={erreurs.max} aide="Vide : sans plafond" />
        <Liste libelle="Statut" value={s.actif ? 'ACTIF' : 'INACTIF'} onChange={(e) => setS({ ...s, actif: e.target.value === 'ACTIF' })}>
          <option value="ACTIF">Actif</option><option value="INACTIF">Désactivé</option>
        </Liste>
      </div>
      <div className="actions">
        <button type="button" className="bouton secondaire" onClick={() => surFermer()}>Annuler</button>
        <button type="submit" className="bouton principal">Enregistrer</button>
      </div>
    </form>
  );
}

/** Récompense du parrain : % des frais d'opération et durée de validité du code reçu. */
function ReglagesParrainage() {
  const { api } = useSession();
  const [pourcentage, setPourcentage] = useState('');
  const [validite, setValidite] = useState('');
  const [message, setMessage] = useState<{ type: 'erreur' | 'succes'; texte: string } | null>(null);
  useEffect(() => {
    api.client.GET('/contenus/parrainage').then(({ data }) => { if (data) { setPourcentage(String(data.pourcentage)); setValidite(String(data.validiteJours)); } });
  }, [api]);

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setMessage(null);
    const p = Number(pourcentage);
    const v = Number(validite);
    if (!/^\d+$/.test(pourcentage) || p < 1 || p > 100 || !/^\d+$/.test(validite) || v < 1 || v > 365) {
      setMessage({ type: 'erreur', texte: 'Réduction de 1 à 100 %, validité de 1 à 365 jours.' });
      return;
    }
    const { error } = await api.client.PUT('/contenus/parrainage', { body: { pourcentage: p, validiteJours: v } });
    setMessage(error ? { type: 'erreur', texte: messageErreur(error as Probleme) } : { type: 'succes', texte: 'Récompense enregistrée. Elle vaut pour les prochains parrainages.' });
  }

  return (
    <form className="carte" onSubmit={enregistrer} noValidate aria-label="Parrainage">
      <h2 className="titre-carte">Parrainage</h2>
      <p className="aide">Quand un filleul paie sa première assurance, son parrain reçoit un code promo personnel. Rien pour le filleul.</p>
      {message && <Alerte type={message.type}>{message.texte}</Alerte>}
      <div className="grille">
        <Champ libelle="Récompense du parrain (%)" inputMode="numeric" value={pourcentage} onChange={(e) => setPourcentage(e.target.value)} aide="Des frais d'opération" />
        <Champ libelle="Validité du code reçu (jours)" inputMode="numeric" value={validite} onChange={(e) => setValidite(e.target.value)} />
      </div>
      <div className="actions"><button type="submit" className="bouton secondaire">Enregistrer le parrainage</button></div>
    </form>
  );
}
