import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSession } from '../../session/ContexteSession';
import { terminer } from '../../session/navigation';
import { formaterNumero, versE164 } from '../../session/telephone';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { EnteteSimple, MessageErreur, Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';

/** Connexion du client : téléphone et code secret de 6 chiffres (A1). */
export default function Connexion() {
  const { connecter, etat } = useSession();
  const fermee = etat.statut === 'anonyme' && etat.fermee;
  const p = useLocalSearchParams<{ suite?: string; telephone?: string }>();
  const [telephone, setTelephone] = useState(p.telephone ?? '');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const essayer = async (pin: string) => {
    const tel = versE164(telephone);
    if (!tel) { setErreur('Numéro à 9 chiffres, par exemple 77 412 08 15'); setCode(''); return; }
    setEnvoi(true);
    const panne = await connecter(tel, pin);
    setEnvoi(false);
    if (!panne) { terminer(p.suite); return; }
    setCode('');
    setErreur(panne.type === 'reseau' ? 'Pas de connexion internet. Réessayez.'
      : panne.type === 'serveur' ? 'Un problème de notre côté. Réessayez.'
      : 'Numéro ou code secret incorrect. Après 3 erreurs, le compte est bloqué 15 minutes. Si votre compte a été suspendu, contactez le service client.');
  };

  const taper = (c: string) => {
    if (envoi || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length === 6) essayer(suite);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Se connecter" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        <Texte accessibilityRole="header" style={s.titre}>Bon retour</Texte>
        {fermee && !erreur && <MessageErreur>Votre session a été fermée. Reconnectez-vous ; si votre compte est suspendu, contactez le service client.</MessageErreur>}
        <View style={{ gap: 6 }}>
          <Texte style={{ fontSize: 14, fontFamily: F.gras }}>Téléphone</Texte>
          <View style={s.champ}>
            <Texte style={{ fontFamily: F.gras, fontSize: 18, color: C.gris }}>+221</Texte>
            <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="telephone" accessibilityLabel="Numéro de téléphone" inputMode="tel" keyboardType="phone-pad" placeholder="77 412 08 15"
              placeholderTextColor="#9A9DA6" value={telephone} onChangeText={(t) => setTelephone(formaterNumero(t))} style={s.saisie} />
          </View>
        </View>
        <Texte style={{ fontSize: 14, fontFamily: F.gras, textAlign: 'center' }}>Votre code secret</Texte>
        <CasesCode valeur={code} masque erreur={!!erreur} />
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />
        <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/compte/inscription', params: { suite: p.suite ?? '/' } })} hitSlop={8}>
          <Texte style={s.lien}>Pas encore de compte ? Créer un compte</Texte>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16 },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu },
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  saisie: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: F.gras, color: C.encre, paddingVertical: 12 },
  lien: { fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline', textAlign: 'center' },
});
