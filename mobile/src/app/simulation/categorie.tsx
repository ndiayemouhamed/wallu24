import { accueil } from '../../session/navigation';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { useCategories } from '../../simulation/categories';
import { BoutonSecondaire, CarteBlanche, EnteteBleu, LigneChoix, Onglets } from '../../ui/composants';
import { C } from '../../ui/theme';


/** H03 : catégorie du véhicule, puis la carte grise (lue pour préremplir le véhicule). */
export default function ChoixCategorie() {
  const { modifier } = useSimulation();
  // Réglées au back office ; disponibles en tête (voiture, moto), puis celles à venir, ordre du catalogue sinon.
  const categories = useCategories();
  const disponiblesDAbord = [...categories].sort((a, b) => Number(b.disponible) - Number(a.disponible));
  return (
    <View style={{ flex: 1, backgroundColor: C.bleu }}>
      <EnteteBleu titre="Auto / Moto" surRetour={() => router.back()} surFermer={() => accueil()} />
      <CarteBlanche pied={<BoutonSecondaire libelle="RETOUR" icone="retour" surAppui={() => router.back()} />}>
        <Onglets actif={0} />
        {disponiblesDAbord.map((c) => (
          <LigneChoix key={c.numero} picto={c.picto} titre={c.titre} sousTitre={c.sousTitre} actif={c.disponible}
            surAppui={() => { modifier({ categorie: c.numero }); router.push('/simulation/carte-grise'); }} />
        ))}
      </CarteBlanche>
    </View>
  );
}
