import { Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold, useFonts } from '@expo-google-fonts/montserrat';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSession } from '../session/ContexteSession';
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
        <FournisseurSession>
        <FournisseurSimulation>
          <StatusBar style="light" />
          {/* Sur un grand écran (version web), l'application garde une largeur de téléphone. */}
          <View style={Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' } : { flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
          </View>
        </FournisseurSimulation>
        </FournisseurSession>
      </FournisseurApi>
    </SafeAreaProvider>
  );
}
