import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { Panne } from '../api/client';
import { Icone } from './Icone';
import { BoutonPrincipal, BoutonSecondaire, Texte } from './composants';
import { C, F } from './theme';

const ILLUS = {
  reseau: { d: 'M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18', couleur: '#8A5A00', fond: '#FFF4D6' },
  serveur: { d: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z', couleur: C.rouge, fond: C.rougeFond },
  attente: { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2', couleur: C.bleu, fond: C.lavande },
};

/** Écrans d'erreur V3 : pas de réseau, trop de demandes, problème du serveur. */
export function EcranPanne({ panne, surReessayer, surRevenir, resume, moto = false }: {
  panne: Exclude<Panne, { type: 'saisie' }>; surReessayer: () => void; surRevenir: () => void; resume?: string;
  /** Résumé d'une moto : pictogramme moto au lieu de la voiture. */
  moto?: boolean;
}) {
  const marges = useSafeAreaInsets();
  const [reste, setReste] = useState(panne.type === 'attente' ? panne.secondes : 0);
  useEffect(() => {
    if (panne.type !== 'attente') return;
    setReste(panne.secondes);
    const t = setInterval(() => setReste((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [panne]);
  const illu = ILLUS[panne.type];
  const titre = { reseau: 'Pas de connexion internet', serveur: 'Un problème de notre côté', attente: 'Patientez un instant' }[panne.type];
  const texte = {
    reseau: 'Vos réponses sont gardées. Réessayez quand vous avez du réseau.',
    serveur: "Ce n'est pas de votre faute. Vos réponses sont gardées.",
    attente: 'Beaucoup de simulations en peu de temps. Vous pourrez réessayer dans :',
  }[panne.type];
  return (
    <View style={[s.ecran, { paddingTop: marges.top + 24, paddingBottom: Math.max(marges.bottom, 16) + 12 }]} accessibilityLiveRegion="polite">
      <View style={[s.illu, { backgroundColor: illu.fond }]}>
        <IllustrationTrace d={illu.d} couleur={illu.couleur} />
      </View>
      <Texte accessibilityRole="header" style={s.titre}>{titre}</Texte>
      <Texte style={s.texte}>{texte}</Texte>
      {panne.type === 'attente' && (
        <Texte style={s.compteur} accessibilityLabel={`${reste} secondes`}>{`${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, '0')}`}</Texte>
      )}
      {resume && panne.type === 'reseau' && <View style={s.resume}><Icone nom={moto ? 'moto' : 'auto'} taille={20} couleur={C.bleu} epaisseur={2} /><Texte style={{ fontFamily: F.gras, fontSize: 13 }}>{resume}</Texte></View>}
      {panne.type === 'serveur' && <Texte style={{ fontSize: 12, color: C.gris }}>{`Référence : ${panne.reference}`}</Texte>}
      <View style={s.boutons}>
        {panne.type !== 'attente' && <BoutonPrincipal libelle="Réessayer" surAppui={surReessayer} />}
        {panne.type === 'attente' && <BoutonPrincipal libelle="Réessayer" surAppui={surReessayer} desactive={reste > 0} />}
        <BoutonSecondaire libelle="Revenir à mes réponses" icone="retour" surAppui={surRevenir} />
      </View>
    </View>
  );
}

function IllustrationTrace({ d, couleur }: { d: string; couleur: string }) {
  return (
    <Svg width={72} height={72} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={d} stroke={couleur} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: C.blanc, alignItems: 'center', paddingHorizontal: 24, gap: 16 },
  illu: { marginTop: 40, width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center' },
  titre: { fontSize: 24, lineHeight: 30, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  texte: { fontSize: 16, lineHeight: 24, color: C.gris, textAlign: 'center', maxWidth: 300 },
  compteur: { fontSize: 44, fontFamily: F.tresGras, color: C.bleu, fontVariant: ['tabular-nums'] },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.doux },
  boutons: { marginTop: 'auto', alignSelf: 'stretch', gap: 10 },
});
