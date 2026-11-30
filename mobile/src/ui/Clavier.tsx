import { Pressable, StyleSheet, View } from 'react-native';
import { Icone } from './Icone';
import { Texte } from './composants';
import { C, F } from './theme';

/** Six cases du code ; la case en cours est soulignée en orange. Les chiffres du code secret sont masqués. */
export function CasesCode({ valeur, longueur = 6, masque = false, erreur = false }: { valeur: string; longueur?: number; masque?: boolean; erreur?: boolean }) {
  return (
    <View style={s.cases} accessible accessibilityLabel={`${valeur.length} chiffres sur ${longueur} saisis`}>
      {Array.from({ length: longueur }, (_, i) => {
        const chiffre = valeur[i];
        const active = i === valeur.length;
        return (
          <View key={i} style={[s.case, active && s.caseActive, erreur && s.caseErreur]}>
            <Texte style={s.chiffre}>{chiffre ? (masque ? '•' : chiffre) : ''}</Texte>
          </View>
        );
      })}
    </View>
  );
}

/** Clavier à gros chiffres (clients peu lettrés, petits écrans). */
export function Clavier({ surChiffre, surEffacer, desactive = false }: { surChiffre: (c: string) => void; surEffacer: () => void; desactive?: boolean }) {
  const touches = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <View style={s.clavier}>
      {touches.map((t, i) => t === '' ? <View key={i} style={s.touche} /> : (
        <Pressable key={i} testID={t === '⌫' ? 'touche-effacer' : `touche-${t}`} accessibilityRole="button"
          accessibilityLabel={t === '⌫' ? 'Effacer' : t} disabled={desactive}
          onPress={() => (t === '⌫' ? surEffacer() : surChiffre(t))}
          style={({ pressed }) => [s.touche, s.toucheActive, pressed && { backgroundColor: C.lavande }, desactive && { opacity: 0.5 }]}>
          {t === '⌫' ? <Icone nom="retour" taille={26} couleur={C.bleu} epaisseur={2.2} /> : <Texte style={s.toucheTexte}>{t}</Texte>}
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  cases: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  case: { width: 46, height: 58, borderRadius: 12, backgroundColor: C.doux, borderBottomWidth: 3, borderBottomColor: C.ligne, alignItems: 'center', justifyContent: 'center' },
  caseActive: { borderBottomColor: C.orange },
  caseErreur: { backgroundColor: C.rougeChamp, borderBottomColor: C.rouge },
  chiffre: { fontSize: 26, fontFamily: F.tresGras, color: C.bleu },
  clavier: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  touche: { width: '30%', height: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  toucheActive: { backgroundColor: C.doux },
  toucheTexte: { fontSize: 26, fontFamily: F.tresGras, color: C.bleu },
});
