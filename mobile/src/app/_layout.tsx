import { Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold, useFonts } from '@expo-google-fonts/montserrat';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSimulation } from '../simulation/ContexteSimulation';

SplashScreen.preventAutoHideAsync();

export default function Racine() {
  const [chargees, erreur] = useFonts({ Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold });
  const pret = chargees || !!erreur;
  useEffect(() => { if (pret) SplashScreen.hideAsync(); }, [pret]);
  if (!pret) return null;
  return (
    <SafeAreaProvider>
      <FournisseurApi>
        <FournisseurSimulation>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
        </FournisseurSimulation>
      </FournisseurApi>
    </SafeAreaProvider>
  );
}
