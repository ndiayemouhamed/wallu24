import { View } from 'react-native';
import { AvisBientot, EcranCompte, Heros } from '../../compte/composants';
import { BoutonPilule } from '../../ui/v3';

/**
 * Parrainer un ami. Le code de parrainage, les filleuls et la récompense viendront de l'API
 * (prochaine PR) : en attendant, l'écran explique le principe et les boutons de partage sont inactifs.
 */
export default function Parrainage() {
  return (
    <EcranCompte titre="Parrainer un ami" pied={
      <>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="partager-whatsapp" libelle="PARTAGER SUR WHATSAPP" icone="message" desactive surAppui={() => {}} /></View>
        <View style={{ flexDirection: 'row' }}><BoutonPilule libelle="Autres applications" icone="partager" ton="gris" desactive surAppui={() => {}} /></View>
      </>
    }>
      <Heros icone="cadeau" teinte="orange" titre="Invitez vos proches" texte="Ils s'assurent avec votre code, et vous êtes récompensé à leur première souscription." />
      <AvisBientot testID="avis-bientot">Le parrainage arrive dans une prochaine version. Votre code et vos filleuls apparaîtront ici.</AvisBientot>
    </EcranCompte>
  );
}
