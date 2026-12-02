import { router } from 'expo-router';
import { View } from 'react-native';
import { AvisBientot, CADRE, EcranCompte, GRIS, Pastille } from '../../compte/composants';
import { nomAppareil } from '../../suivi/appareil';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule } from '../../ui/v3';

/**
 * Appareils connectés. Cet appareil est connu ici ; la liste des autres et leur déconnexion
 * viendront de l'API (prochaine PR).
 */
export default function Appareils() {
  const [modele, systeme] = nomAppareil().split(' · ');
  return (
    <EcranCompte titre="Appareils connectés" pied={
      <View style={{ flexDirection: 'row' }}><BoutonPilule testID="changer-code" libelle="Changer mon code secret" icone="cadenas" ton="gris" surAppui={() => router.push('/compte/modifier-code')} /></View>
    }>
      <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris }}>Ces téléphones sont connectés à votre compte. Un appareil inconnu ? Changez votre code secret.</Texte>
      <View testID="cet-appareil" style={{ borderWidth: 1, borderColor: CADRE, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pastille icone="mobile" teinte="violet" taille={44} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{modele}</Texte>
          {systeme && <Texte style={{ fontSize: 12, color: GRIS }}>{systeme}</Texte>}
        </View>
        <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#E3F5EA' }}>
          <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: '#17663D' }}>Cet appareil</Texte>
        </View>
      </View>
      <AvisBientot>La liste de vos autres appareils, et leur déconnexion, arrivent dans une prochaine version.</AvisBientot>
    </EcranCompte>
  );
}
