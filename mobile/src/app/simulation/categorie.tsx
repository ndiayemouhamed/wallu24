import { router } from 'expo-router';
import { View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import type { NomPicto } from '../../ui/Icone';
import { BoutonSecondaire, CarteBlanche, EnteteBleu, LigneChoix, Onglets } from '../../ui/composants';
import { C } from '../../ui/theme';

/** Catégories de véhicule. Seule la catégorie 1 a des barèmes pour l'instant (T11). */
export const CATEGORIES: { numero: number; titre: string; sousTitre: string; picto: NomPicto; disponible: boolean }[] = [
  { numero: 1, titre: 'Particuliers / Tourisme', sousTitre: 'Voitures personnelles', picto: 'auto', disponible: true },
  { numero: 2, titre: 'Transport (privé) de marchandises', sousTitre: 'Camionnettes et camions', picto: 'camion', disponible: false },
  { numero: 3, titre: 'Transport (public) de marchandises', sousTitre: 'Camions de transport', picto: 'camion2', disponible: false },
  { numero: 4, titre: 'Transport (public) de voyageurs', sousTitre: 'Bus, cars, taxis', picto: 'bus', disponible: false },
  { numero: 5, titre: 'Moto (2, 3, 4 roues)', sousTitre: 'Motos, scooters, tricycles', picto: 'moto', disponible: false },
];

/** H03 : catégorie du véhicule. */
export default function ChoixCategorie() {
  const { modifier } = useSimulation();
  return (
    <View style={{ flex: 1, backgroundColor: C.bleu }}>
      <EnteteBleu titre="Auto / Moto" surRetour={() => router.back()} surFermer={() => router.dismissAll()} />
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
