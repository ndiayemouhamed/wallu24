import { accueil } from '../../session/navigation';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { appeler, type Branche, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { EcranPanne } from '../../ui/EcranPanne';
import type { NomPicto } from '../../ui/Icone';
import { BoutonSecondaire, CarteBlanche, EnteteBleu, LigneChoix, Onglets } from '../../ui/composants';
import { C } from '../../ui/theme';

const TYPES: { type: string; titre: string; picto: NomPicto; route?: '/simulation/categorie' }[] = [
  { type: 'AUTO', titre: 'Auto / Moto', picto: 'auto', route: '/simulation/categorie' },
  { type: 'SANTE', titre: 'Santé', picto: 'sante' },
  { type: 'HABITAT', titre: 'Habitation', picto: 'maison' },
  { type: 'VOYAGE', titre: 'Voyage', picto: 'voyage' },
];
const SOUS = "Des produits d'assurance adaptés à vos besoins";

/** H01 : choix de la branche. Une branche n'est active que si l'API la propose (C3) et que l'app sait la simuler. */
export default function ChoixBranche() {
  const api = useApi();
  const { modifier } = useSimulation();
  const [branches, setBranches] = useState<Branche[] | null>(null);
  const [panne, setPanne] = useState<Panne | null>(null);
  const charger = useCallback(() => {
    setPanne(null);
    appeler(() => api.GET('/branches')).then((r) => (r.ok ? setBranches(r.donnees) : setPanne(r.panne)));
  }, [api]);
  useEffect(charger, [charger]);

  if (panne && panne.type !== 'saisie') return <EcranPanne panne={panne} surReessayer={charger} surRevenir={() => router.back()} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bleu }}>
      <EnteteBleu titre="Faire une simulation" surRetour={() => router.back()} surFermer={() => accueil()} />
      <CarteBlanche pied={<BoutonSecondaire libelle="RETOUR" icone="retour" surAppui={() => router.back()} />}>
        <Onglets actif={0} />
        {!branches ? <ActivityIndicator color={C.bleu} style={{ marginTop: 32 }} accessibilityLabel="Chargement" /> : TYPES.map((t) => {
          const branche = branches.find((b) => b.type === t.type);
          const actif = !!t.route && !!branche;
          return <LigneChoix key={t.type} picto={t.picto} titre={t.titre} sousTitre={SOUS} actif={actif}
            surAppui={() => { if (!t.route || !branche) return; modifier({ brancheId: branche.id }); router.push(t.route); }} />;
        })}
      </CarteBlanche>
    </View>
  );
}
