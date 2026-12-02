import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AvisBientot, CADRE, EcranCompte, Heros } from '../../compte/composants';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule } from '../../ui/v3';

const PERTES = ['vos simulations et devis enregistrés', 'vos véhicules enregistrés', 'vos filleuls et codes promo', "l'accès à vos attestations dans l'application"];

/**
 * Supprimer le compte : ce qui est perdu, case « je comprends », bouton rouge.
 * La suppression par l'API (et la règle pour les contrats en cours) arrive à la prochaine PR.
 */
export default function Supprimer() {
  const [compris, setCompris] = useState(false);
  const [demande, setDemande] = useState(false);
  return (
    <EcranCompte titre="Supprimer mon compte" pied={
      <>
        <Pressable testID="supprimer" accessibilityRole="button" accessibilityState={{ disabled: !compris }} disabled={!compris} onPress={() => setDemande(true)}
          style={({ pressed }) => [s.rouge, !compris && { backgroundColor: '#E3E4E8' }, pressed && { opacity: 0.85 }]}>
          <Icone nom="poubelle" taille={20} couleur={compris ? C.blanc : '#6B6E75'} epaisseur={2} />
          <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 14, fontFamily: F.tresGras, color: compris ? C.blanc : '#6B6E75' }}>SUPPRIMER MON COMPTE</Texte>
        </Pressable>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="garder" libelle="Garder mon compte" ton="gris" surAppui={() => router.back()} /></View>
      </>
    }>
      <Heros icone="poubelle" teinte="rouge" titre="Supprimer votre compte ?" texte="C'est définitif. Vous perdez :" />
      <View style={s.liste}>
        {PERTES.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icone nom="fermer" taille={18} couleur="#B02E2E" epaisseur={2.4} />
            <Texte style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{p}</Texte>
          </View>
        ))}
      </View>
      <Pressable testID="case-compris" accessibilityRole="checkbox" accessibilityState={{ checked: compris }} onPress={() => { setCompris(!compris); setDemande(false); }} style={s.case}>
        <View style={[s.carre, compris && { backgroundColor: '#B02E2E', borderColor: '#B02E2E' }]}>
          {compris && <Icone nom="coche" taille={16} couleur={C.blanc} epaisseur={3} />}
        </View>
        <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.demi }}>Je comprends que c'est définitif</Texte>
      </Pressable>
      {demande && <AvisBientot testID="avis-bientot">La suppression du compte arrive dans une prochaine version. Votre compte n'a pas été supprimé.</AvisBientot>}
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  liste: { gap: 10, padding: 14, borderWidth: 1, borderColor: CADRE, borderRadius: 18 },
  case: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  carre: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#8A8E9C', alignItems: 'center', justifyContent: 'center' },
  rouge: { height: 54, borderRadius: 999, backgroundColor: '#B02E2E', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
});
