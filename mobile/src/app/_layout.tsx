import { Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold, useFonts } from '@expo-google-fonts/montserrat';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { C, LARGEUR_MAX } from '../ui/theme';
import { V3 } from '../ui/v3';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FournisseurApi } from '../api/ContexteApi';
import { FournisseurSession } from '../session/ContexteSession';
import { FournisseurSimulation } from '../simulation/ContexteSimulation';
import { FournisseurJournal } from '../suivi/ContexteJournal';
import { FournisseurApplication } from '../application/ContexteApplication';
import { BandeauReseau } from '../ui/BandeauReseau';
import { demarrerSentry } from '../application/sentry';

SplashScreen.preventAutoHideAsync();
// Erreurs vers Sentry, seulement si un DSN est configuré (sinon : rien).
void demarrerSentry();

export default function Racine() {
  const [chargees, erreur] = useFonts({ Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold, Montserrat_800ExtraBold });
  const pret = chargees || !!erreur;
  useEffect(() => { if (pret) SplashScreen.hideAsync(); }, [pret]);
  if (!pret) return null;
  return (
    <SafeAreaProvider>
      <FournisseurApi>
        <FournisseurJournal>
        <FournisseurApplication>
        <FournisseurSession>
        <FournisseurSimulation>
          <StatusBar style="light" />
          {/* Grand écran (Fold ouvert, tablette, web) : l'application garde une largeur de téléphone, centrée. */}
          <View style={{ flex: 1, backgroundColor: V3.bleu }}>
          <View style={{ flex: 1, width: '100%', maxWidth: LARGEUR_MAX, alignSelf: 'center', backgroundColor: C.blanc }}>
            <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
              {/* Paiement : feuille posée sur le devis, qu'on voit derrière le voile (maquette V3). */}
              <Stack.Screen name="souscription/paiement/[id]" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }} />
              {/* Déconnexion : feuille de confirmation posée sur les paramètres. */}
              <Stack.Screen name="compte/deconnexion" options={{ presentation: 'transparentModal', animation: 'slide_from_bottom' }} />
            </Stack>
            <BandeauReseau />
          </View>
          </View>
        </FournisseurSimulation>
        </FournisseurSession>
        </FournisseurApplication>
        </FournisseurJournal>
      </FournisseurApi>
    </SafeAreaProvider>
  );
}
