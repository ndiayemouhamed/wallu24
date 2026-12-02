import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { formaterNumero, versE164 } from '../../session/telephone';
import { Icone } from '../../ui/Icone';
import { BoutonPrincipal, EnteteSimple, MessageErreur, Pied, Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';

type Type = 'PARTICULIER' | 'PROFESSIONNEL';
type Civilite = 'MONSIEUR' | 'MADAME';
type Erreurs = Partial<Record<'nom' | 'prenom' | 'telephone' | 'email' | 'general', string>>;

function Choix<T extends string>({ options, valeur, surChoix, libelle }: { options: [T, string][]; valeur: T; surChoix: (v: T) => void; libelle: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={libelle} style={s.segments}>
      {options.map(([v, l]) => (
        <Pressable key={v} testID={`choix-${v}`} accessibilityRole="radio" accessibilityState={{ checked: valeur === v }} onPress={() => surChoix(v)}
          style={[s.segment, valeur === v && s.segmentChoisi]}>
          <Texte style={{ fontFamily: F.gras, fontSize: 15, color: valeur === v ? C.blanc : C.encre }}>{l}</Texte>
        </Pressable>
      ))}
    </View>
  );
}

function Champ({ libelle, erreur, children }: { libelle: string; erreur?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{libelle}</Texte>
      <View style={[s.champ, !!erreur && s.champErreur]}>{children}</View>
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
    </View>
  );
}

/** Écran V3 « Nouveau compte » : identité, puis code reçu par SMS ou e-mail. */
export default function Inscription() {
  const api = useApi();
  const { suite } = useLocalSearchParams<{ suite?: string }>();
  const [type, setType] = useState<Type>('PARTICULIER');
  const [civilite, setCivilite] = useState<Civilite>('MONSIEUR');
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [envoi, setEnvoi] = useState(false);
  const [dejaInscrit, setDejaInscrit] = useState(false);

  const verifier = (): Erreurs => {
    const e: Erreurs = {};
    if (!nom.trim()) e.nom = 'Écrivez votre nom';
    if (!prenom.trim()) e.prenom = 'Écrivez votre prénom';
    if (!versE164(telephone)) e.telephone = 'Numéro à 9 chiffres, par exemple 77 412 08 15';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = 'Adresse e-mail invalide';
    return e;
  };

  const inscrire = async () => {
    const e = verifier();
    setErreurs(e);
    setDejaInscrit(false);
    if (Object.keys(e).length) return;
    setEnvoi(true);
    const tel = versE164(telephone)!;
    const r = await appeler(() => api.POST('/inscriptions', { body: {
      type, civilite, nom: nom.trim(), prenom: prenom.trim(), telephone: tel, email: email.trim() || null,
    } }));
    setEnvoi(false);
    if (r.ok) {
      const i = r.donnees;
      router.push({ pathname: '/compte/code', params: { id: i.id, canal: i.canal, destination: i.destination, renvoi: String(i.renvoiDans), demo: i.codeDemo ?? '', suite: suite ?? '/' } });
      return;
    }
    const p = r.panne;
    if (p.type === 'saisie' && p.probleme.code === 'VALEUR_DEJA_UTILISEE') { setDejaInscrit(true); setErreurs({ telephone: 'Ce numéro a déjà un compte' }); return; }
    if (p.type === 'saisie') { setErreurs({ general: p.probleme.detail ?? 'Une réponse est à vérifier.' }); return; }
    setErreurs({ general: p.type === 'reseau' ? 'Pas de connexion internet. Réessayez.' : p.type === 'attente' ? 'Trop de demandes de code. Réessayez dans une heure.' : 'Un problème de notre côté. Réessayez.' });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Créer un compte Walloo24" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        <Texte accessibilityRole="header" style={s.titre}>Nouveau compte</Texte>
        <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/compte/connexion', params: { suite: suite ?? '/' } })} hitSlop={8}>
          <Texte style={s.lien}>J'ai déjà un compte · me connecter</Texte>
        </Pressable>
        {erreurs.general && <MessageErreur>{erreurs.general}</MessageErreur>}
        <Choix libelle="Type de client" valeur={type} surChoix={setType} options={[['PARTICULIER', 'Particulier'], ['PROFESSIONNEL', 'Professionnel']]} />
        <Choix libelle="Civilité" valeur={civilite} surChoix={setCivilite} options={[['MONSIEUR', 'Monsieur'], ['MADAME', 'Madame']]} />
        <Champ libelle="Nom *" erreur={erreurs.nom}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="nom" accessibilityLabel="Nom" value={nom} onChangeText={setNom} autoCapitalize="words" style={s.saisie} maxLength={80} />
        </Champ>
        <Champ libelle="Prénom *" erreur={erreurs.prenom}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="prenom" accessibilityLabel="Prénom" value={prenom} onChangeText={setPrenom} autoCapitalize="words" style={s.saisie} maxLength={80} />
        </Champ>
        <Champ libelle="Téléphone *" erreur={erreurs.telephone}>
          <Texte style={{ fontFamily: F.gras, fontSize: 18, color: C.gris }}>+221</Texte>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="telephone" accessibilityLabel="Numéro de téléphone" inputMode="tel" keyboardType="phone-pad" placeholder="77 412 08 15"
            placeholderTextColor="#9A9DA6" value={telephone} onChangeText={(t) => setTelephone(formaterNumero(t))} style={s.saisie} />
        </Champ>
        {dejaInscrit && (
          <BoutonPrincipal libelle="Me connecter" icone="personne" surAppui={() => router.replace({ pathname: '/compte/connexion', params: { suite: suite ?? '/', telephone } })} />
        )}
        <Champ libelle="E-mail (facultatif)" erreur={erreurs.email}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="email" accessibilityLabel="Adresse e-mail, facultative" inputMode="email" keyboardType="email-address" autoCapitalize="none"
            value={email} onChangeText={setEmail} style={s.saisie} maxLength={254} />
        </Champ>
        <View style={s.aide}>
          <Icone nom="alerte" taille={18} couleur={C.bleu} epaisseur={2} />
          <Texte style={{ flex: 1, fontSize: 12, lineHeight: 17, color: C.gris }}>Nous vous envoyons un code pour vérifier votre compte.</Texte>
        </View>
      </ScrollView>
      <Pied><BoutonPrincipal testID="sinscrire" libelle={envoi ? 'Envoi…' : "S'INSCRIRE"} desactive={envoi} surAppui={inscrire} /></Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24, gap: 16 },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu },
  lien: { fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' },
  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: C.doux },
  segment: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentChoisi: { backgroundColor: C.bleu },
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  saisie: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: F.gras, color: C.encre, paddingVertical: 12 },
  aide: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: C.lavande },
});
