import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AvisBientot, EcranCompte, Heros } from '../../compte/composants';
import { Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

/** Code promo : saisie et liste des codes. Vérification par l'API à la prochaine PR. */
export default function CodePromo() {
  const [code, setCode] = useState('');
  const [envoye, setEnvoye] = useState(false);
  return (
    <EcranCompte titre="Code promo" pied={
      <View style={{ flexDirection: 'row' }}><BoutonPilule testID="appliquer" libelle="APPLIQUER" icone="coche" desactive={code.trim().length < 3} surAppui={() => setEnvoye(true)} /></View>
    }>
      <Heros icone="etiquette" teinte="orange" titre="Vous avez un code ?" texte="La réduction s'applique à votre prochain paiement." />
      <View style={{ gap: 6 }}>
        <Texte nativeID="libelle-code" style={{ fontSize: 13, fontFamily: F.gras, color: C.gris }}>Code promo</Texte>
        <TextInput testID="champ-code-promo" accessibilityLabelledBy="libelle-code" accessibilityLabel="Code promo" value={code}
          onChangeText={(t) => { setCode(t.toUpperCase().replace(/\s/g, '')); setEnvoye(false); }}
          placeholder="Ex. : BIENVENUE" placeholderTextColor="#8A8E9C" autoCapitalize="characters" autoCorrect={false} maxLength={30}
          maxFontSizeMultiplier={ECHELLE_MAX} style={s.champ} />
      </View>
      {envoye && <AvisBientot testID="avis-bientot">Les codes promo arrivent dans une prochaine version. Votre code n'a pas encore été enregistré.</AvisBientot>}
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  champ: { height: 58, paddingHorizontal: 16, borderWidth: 1.5, borderColor: V3.pointille, borderRadius: 14, fontFamily: F.tresGras, fontSize: 18, letterSpacing: 1, color: C.encre },
});
