import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { appeler, type ObjetDemande, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { dateCourte } from '../../simulation/offres';
import { formaterDate, lireDate } from '../../objets/outils';
import { accueil, retour } from '../../session/navigation';
import { ANNEE_MIN, CV_MAX } from '../../simulation/regles';
import { erreurIdentifiant, identifiantRepris, immatriculationValide, normaliserImmatriculation, typeIdentifiant } from '../../souscription/outils';
import { ChoixIdentifiant, formaterIdentifiant, IDENTIFIANT } from '../../ui/Identifiant';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone, type NomIcone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { BoutonPilule, EcranCarte, V3 } from '../../ui/v3';

type Champ = 'immatriculation' | 'marque' | 'modele' | 'annee' | 'puissanceFiscaleCv' | 'finVisiteTechnique';
type Erreurs = Partial<Record<Champ, string>>;

/** Ajouter ou modifier un véhicule (maquette V3 « ajouter un véhicule ») ; « ?id= » pour modifier. */
export default function AjoutObjet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const api = useApi();
  const [pret, setPret] = useState(!id);
  const [type, setType] = useState<'plaque' | 'chassis'>('plaque');
  const [immat, setImmat] = useState('');
  const [marque, setMarque] = useState('');
  const [modele, setModele] = useState('');
  const [annee, setAnnee] = useState('');
  const [cv, setCv] = useState('');
  const [visite, setVisite] = useState('');
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [message, setMessage] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!id) return;
    appeler(() => api.GET('/objets/{id}', { params: { path: { id } } })).then((r) => {
      if (r.ok) {
        const o = r.donnees;
        const repris = identifiantRepris(o.immatriculation);
        setType(typeIdentifiant(repris)); setImmat(repris); setMarque(o.marque ?? ''); setModele(o.modele ?? ''); setAnnee(String(o.annee));
        setCv(String(o.puissanceFiscaleCv)); setVisite(o.finVisiteTechnique ? dateCourte(o.finVisiteTechnique) : '');
      } else if (r.panne.type !== 'saisie') setPanne(r.panne);
      else setMessage(r.panne.probleme.detail ?? 'Véhicule introuvable.');
      setPret(true);
    });
  }, [api, id]);

  if (panne) return <EcranPanne panne={panne} surReessayer={() => { setPanne(null); enregistrer(); }} surRevenir={retour} />;
  if (!pret) return <Chargement libelle="Chargement du véhicule" />;

  function verifier(): { demande: ObjetDemande | null; erreurs: Erreurs } {
    const e: Erreurs = {};
    const anneeMax = new Date().getUTCFullYear() + 1;
    if (!immatriculationValide(immat)) e.immatriculation = erreurIdentifiant(type, immat);
    if (!/^\d{4}$/.test(annee) || Number(annee) < ANNEE_MIN || Number(annee) > anneeMax) e.annee = `Année entre ${ANNEE_MIN} et ${anneeMax}`;
    if (!/^\d{1,3}$/.test(cv) || Number(cv) < 1) e.puissanceFiscaleCv = 'Puissance en CV, par exemple 8';
    const vt = visite.trim() ? lireDate(visite) : null;
    if (visite.trim() && !vt) e.finVisiteTechnique = 'Date au format JJ/MM/AAAA';
    if (Object.keys(e).length) return { demande: null, erreurs: e };
    return {
      erreurs: e,
      demande: {
        immatriculation: normaliserImmatriculation(immat), marque: marque.trim() || null, modele: modele.trim() || null,
        annee: Number(annee), puissanceFiscaleCv: Number(cv), finVisiteTechnique: vt,
      },
    };
  }

  async function enregistrer() {
    const v = verifier();
    setErreurs(v.erreurs);
    setMessage(null);
    if (!v.demande) return;
    const body = v.demande;
    setEnvoi(true);
    const r = id
      ? await appeler(() => api.PUT('/objets/{id}', { params: { path: { id } }, body }))
      : await appeler(() => api.POST('/objets', { body }));
    setEnvoi(false);
    if (r.ok) { retour(); return; }
    if (r.panne.type !== 'saisie') { setPanne(r.panne); return; }
    const p = r.panne.probleme;
    const parChamp: Erreurs = {};
    for (const e of p.erreurs ?? []) if (e.champ in LIBELLES) parChamp[e.champ as Champ] = p.code === 'VALEUR_DEJA_UTILISEE' ? 'Ce véhicule est déjà dans vos objets' : e.message;
    setErreurs(parChamp);
    if (!Object.keys(parChamp).length) setMessage(p.detail ?? 'Vérifiez les informations.');
  }

  const pied = (
    <>
      <BoutonPilule libelle="RETOUR" icone="retour" ton="gris" surAppui={retour} />
      <BoutonPilule testID="enregistrer" libelle={envoi ? 'UN INSTANT…' : 'ENREGISTRER'} icone="coche" flex={1.3} desactive={envoi} surAppui={enregistrer} />
    </>
  );
  const changer = (champ: Champ, f: (t: string) => void) => (t: string) => { f(t); setErreurs((e) => ({ ...e, [champ]: undefined })); };

  return (
    <EcranCarte titre={id ? 'Modifier le véhicule' : 'Ajouter un véhicule'} surRetour={retour} surFermer={accueil} pied={pied}>
      {message && <MessageErreur>{message}</MessageErreur>}
      <ChoixIdentifiant type={type} surChoix={(t) => { if (t !== type) { setType(t); setImmat(''); setErreurs((e) => ({ ...e, immatriculation: undefined })); } }} />
      <Case icone={type === 'plaque' ? 'plaque' : 'document'} champ="immatriculation" libelle={IDENTIFIANT[type].libelle} requis erreur={erreurs.immatriculation}>
        <Saisie champ="immatriculation" testID="champ-immatriculation" accessibilityLabel={IDENTIFIANT[type].libelle} value={immat} autoCapitalize="characters" autoCorrect={false}
          maxLength={IDENTIFIANT[type].longueur} placeholder={IDENTIFIANT[type].exemple}
          onChangeText={changer('immatriculation', (t) => setImmat(formaterIdentifiant(type, t)))} />
      </Case>
      <View style={s.grille}>
        <Case icone="auto" champ="marque" erreur={erreurs.marque}>
          <Saisie champ="marque" testID="champ-marque" value={marque} maxLength={40} placeholder="Toyota" onChangeText={changer('marque', setMarque)} />
        </Case>
        <Case icone="auto" champ="modele" erreur={erreurs.modele}>
          <Saisie champ="modele" testID="champ-modele" value={modele} maxLength={40} placeholder="Corolla" onChangeText={changer('modele', setModele)} />
        </Case>
      </View>
      <View style={s.grille}>
        <Case icone="calendrier" champ="annee" requis erreur={erreurs.annee}>
          <Saisie champ="annee" testID="champ-annee" value={annee} keyboardType="number-pad" maxLength={4} placeholder="2018"
            onChangeText={changer('annee', (t) => setAnnee(t.replace(/\D/g, '')))} />
        </Case>
        <Case icone="eclair" champ="puissanceFiscaleCv" requis erreur={erreurs.puissanceFiscaleCv}>
          <Saisie champ="puissanceFiscaleCv" testID="champ-cv" value={cv} keyboardType="number-pad" maxLength={3} placeholder={String(Math.min(8, CV_MAX))}
            onChangeText={changer('puissanceFiscaleCv', (t) => setCv(t.replace(/\D/g, '')))} />
        </Case>
      </View>
      <Case icone="calendrier" champ="finVisiteTechnique" erreur={erreurs.finVisiteTechnique}>
        <Saisie champ="finVisiteTechnique" testID="champ-visite" value={visite} keyboardType="number-pad" maxLength={10} placeholder="JJ/MM/AAAA"
          onChangeText={changer('finVisiteTechnique', (t) => setVisite(formaterDate(t)))} />
      </Case>
      <Texte style={{ fontSize: 12, color: C.gris }}>* obligatoire. Marque, modèle et visite technique sont facultatifs.</Texte>
    </EcranCarte>
  );
}

const LIBELLES: Record<Champ, string> = {
  immatriculation: 'Immatriculation', marque: 'Marque', modele: 'Modèle', annee: 'Année',
  puissanceFiscaleCv: 'Puissance (CV)', finVisiteTechnique: 'Fin de la visite technique',
};

/** Case de saisie de la maquette : pictogramme, petit libellé, valeur en gras. */
function Case({ icone, champ, libelle, requis, erreur, children }: { icone: NomIcone; champ: Champ; libelle?: string; requis?: boolean; erreur?: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={[s.case, !!erreur && { borderColor: C.rouge, borderWidth: 2, backgroundColor: C.rougeChamp }]}>
        <Icone nom={icone} taille={22} couleur={V3.bleu} epaisseur={2} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texte style={{ fontSize: 12, color: C.gris }}>{libelle ?? LIBELLES[champ]}{requis && <Texte style={{ fontSize: 12, color: '#B00020' }}>*</Texte>}</Texte>
          {children}
        </View>
      </View>
      {!!erreur && <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.rouge }}>{erreur}</Texte>}
    </View>
  );
}

function Saisie({ champ, ...p }: TextInputProps & { champ: Champ }) {
  return <TextInput maxFontSizeMultiplier={ECHELLE_MAX} accessibilityLabel={LIBELLES[champ]} placeholderTextColor="#9A9DA6" {...p} style={s.saisie} />;
}

const s = StyleSheet.create({
  grille: { flexDirection: 'row', gap: 10 },
  case: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 6, paddingHorizontal: 14, borderWidth: 1, borderColor: C.ligne, borderRadius: 14 },
  saisie: { flexShrink: 1, minWidth: 0, padding: 0, fontSize: 16, fontFamily: F.gras, color: C.encre },
});
