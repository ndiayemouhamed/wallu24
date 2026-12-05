import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useApiComplete } from '../api/ContexteApi';
import { Icone } from './Icone';
import { Texte } from './composants';
import { C, F } from './theme';
import { V3 } from './v3';

/** Hors ligne : l'application vérifie d'elle-même toutes les 15 secondes si le réseau est revenu. */
export const VERIFICATION_MS = 15_000;
/** « Connexion rétablie » reste affiché 3 secondes. */
const RETABLIE_MS = 3_000;

/**
 * Bandeau commun à tous les écrans : « Pas de connexion internet » dès qu'un appel n'aboutit pas,
 * puis « Connexion rétablie » quand le réseau revient. Les écrans gardent leurs propres messages
 * (écran « Pas de connexion », « nous réessayons ») ; le bandeau prévient même quand l'appel raté
 * était discret (logos, promotions, journal).
 */
export function BandeauReseau() {
  const { client, reseau } = useApiComplete();
  const marges = useSafeAreaInsets();
  const etat = useSyncExternalStore(reseau.abonner, reseau.etat, reseau.etat);
  const [retablie, setRetablie] = useState(false);
  const [verification, setVerification] = useState(false);
  const precedent = useRef(etat);

  const verifier = useCallback(async () => {
    setVerification(true);
    // Appel public et léger ; son issue met l'état du réseau à jour.
    await client.GET('/branches').catch(() => undefined);
    setVerification(false);
  }, [client]);

  useEffect(() => {
    if (precedent.current === 'hors_ligne' && etat === 'en_ligne') {
      setRetablie(true);
      const t = setTimeout(() => setRetablie(false), RETABLIE_MS);
      precedent.current = etat;
      return () => clearTimeout(t);
    }
    precedent.current = etat;
    if (etat === 'hors_ligne') setRetablie(false);
  }, [etat]);

  useEffect(() => {
    if (etat !== 'hors_ligne') return;
    const t = setInterval(() => { void verifier(); }, VERIFICATION_MS);
    const abonnement = AppState.addEventListener('change', (e) => { if (e === 'active') void verifier(); });
    return () => { clearInterval(t); abonnement.remove(); };
  }, [etat, verifier]);

  if (etat === 'en_ligne' && !retablie) return null;
  const horsLigne = etat === 'hors_ligne';
  return (
    <View pointerEvents="box-none" style={[s.place, { top: marges.top + 6 }]}>
      <View testID="bandeau-reseau" accessibilityRole="alert" accessibilityLiveRegion="polite"
        style={[s.bandeau, horsLigne ? { backgroundColor: V3.jaune, borderColor: '#F3D27A' } : { backgroundColor: V3.vertFond, borderColor: '#B9E3A6' }]}>
        {horsLigne ? (
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18" stroke={V3.jauneTexte} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        ) : (
          <Icone nom="coche" taille={18} couleur={C.vert} epaisseur={2.4} />
        )}
        <Texte style={[s.texte, { color: horsLigne ? V3.jauneTexte : C.vert }]}>
          {horsLigne ? 'Pas de connexion internet' : 'Connexion rétablie'}
        </Texte>
        {horsLigne && (
          <Pressable testID="bandeau-reessayer" accessibilityRole="button" accessibilityLabel="Réessayer la connexion" disabled={verification}
            onPress={() => { void verifier(); }} hitSlop={8} style={({ pressed }) => [s.bouton, (pressed || verification) && { opacity: 0.6 }]}>
            <Texte style={{ fontFamily: F.tresGras, fontSize: 13, color: V3.jauneTexte, textDecorationLine: 'underline' }}>
              {verification ? 'Un instant…' : 'Réessayer'}
            </Texte>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  place: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 10, elevation: 10 },
  bandeau: {
    flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', minHeight: 40, paddingVertical: 8, paddingHorizontal: 14,
    borderRadius: 999, borderWidth: 1, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  texte: { flexShrink: 1, minWidth: 0, fontFamily: F.gras, fontSize: 13 },
  bouton: { minHeight: 32, justifyContent: 'center', paddingLeft: 4 },
});
