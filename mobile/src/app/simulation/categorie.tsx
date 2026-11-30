import { accueil } from '../../session/navigation';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { CATEGORIES } from '../../simulation/categories';
import { BoutonSecondaire, CarteBlanche, EnteteBleu, LigneChoix, Onglets } from '../../ui/composants';
import { C } from '../../ui/theme';


/** H03 : catégorie du véhicule. */
export default function ChoixCategorie() {
  const { modifier } = useSimulation();
  return (
    <View style={{ flex: 1, backgroundColor: C.bleu }}>
      <EnteteBleu titre="Auto / Moto" surRetour={() => router.back()} surFermer={() => accueil()} />
      <CarteBlanche pied={<BoutonSecondaire libelle="RETOUR" icone="retour" surAppui={() => router.back()} />}>
        <Onglets actif={0} />
        {CATEGORIES.map((c) => (
          <LigneChoix key={c.numero} picto={c.picto} titre={c.titre} sousTitre={c.sousTitre} actif={c.disponible}
            surAppui={() => { modifier({ categorie: c.numero }); router.push('/simulation/vehicule'); }} />
        ))}
      </CarteBlanche>
    </View>
  );
}
