import { useEffect, useState, type FormEvent } from 'react';
import type { Probleme } from '../api/client';
import { erreursParChamp, messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Alerte, Champ } from '../commun/composants';
import { dateCourte } from '../commun/saisie';

/** « 77 123 45 67 », « 338001020 » ou « +221 33 800 10 20 » → « +221338001020 » ; vide si vide ; null si invalide. */
export function versInternational(saisie: string): string | null {
  const t = saisie.trim();
  if (!t) return '';
  let chiffres = t.replace(/\D/g, '');
  if (t.startsWith('00')) chiffres = chiffres.slice(2);
  else if (!t.startsWith('+') && chiffres.length === 9) chiffres = `221${chiffres}`;
  const e164 = `+${chiffres}`;
  return /^\+[1-9][0-9]{7,14}$/.test(e164) ? e164 : null;
}

/** Coordonnées du service client affichées dans l'application (Paramètres › Service client). */
export function ServiceClient() {
  const { api } = useSession();
  const [telephone, setTelephone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [horaires, setHoraires] = useState('');
  const [modifie, setModifie] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  function remplir(a: { telephone?: string; whatsapp?: string; horaires?: string; modifieLe?: string }) {
    setTelephone(a.telephone ?? ''); setWhatsapp(a.whatsapp ?? ''); setHoraires(a.horaires ?? '');
    setModifie(a.modifieLe ?? null);
  }
  useEffect(() => { api.client.GET('/contenus/assistance').then(({ data }) => { if (data) remplir(data); }); }, [api]);

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    setErreur(null); setSucces(null);
    const tel = versInternational(telephone);
    const wa = versInternational(whatsapp);
    const e: Record<string, string> = {};
    if (tel === null) e.telephone = 'Numéro à 9 chiffres (33 800 10 20) ou au format international.';
    if (wa === null) e.whatsapp = 'Numéro à 9 chiffres (77 123 45 67) ou au format international.';
    if (horaires.trim().length > 120) e.horaires = '120 caractères au plus.';
    setErreurs(e);
    if (Object.keys(e).length) { setErreur('Certains champs sont à corriger.'); return; }
    setEnvoi(true);
    const { data, error } = await api.client.PUT('/contenus/assistance', { body: { telephone: tel!, whatsapp: wa!, horaires: horaires.trim() } });
    setEnvoi(false);
    if (error) { setErreurs(erreursParChamp(error as Probleme)); setErreur(messageErreur(error as Probleme)); return; }
    remplir(data!);
    setSucces("Coordonnées enregistrées. Elles s'affichent tout de suite dans l'application.");
  }

  return (
    <>
      <div className="entete-page">
        <div>
          <h1 className="titre-page">Service client</h1>
          <p className="aide">{modifie ? `Modifié le ${dateCourte(modifie)}. ` : ''}Affiché dans l'application, rubrique Paramètres › Service client. Un champ vide n'est pas affiché.</p>
        </div>
      </div>
      <form onSubmit={enregistrer} noValidate className="formulaire">
        {erreur && <Alerte>{erreur}</Alerte>}
        {succes && <Alerte type="succes">{succes}</Alerte>}
        <section className="carte">
          <h2 className="titre-carte">Coordonnées</h2>
          <div className="grille">
            <Champ libelle="Téléphone (appel)" inputMode="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} erreur={erreurs.telephone} aide="Bouton « Appeler »" disabled={envoi} />
            <Champ libelle="WhatsApp" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} erreur={erreurs.whatsapp} aide="Boutons « Écrire sur WhatsApp » et « Être rappelé »" disabled={envoi} />
            <Champ libelle="Horaires" value={horaires} onChange={(e) => setHoraires(e.target.value)} erreur={erreurs.horaires} aide="Ex. : du lundi au samedi, de 8 h à 20 h" maxLength={120} large disabled={envoi} />
          </div>
        </section>
        <div className="actions"><button type="submit" className="bouton principal" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </form>
    </>
  );
}
