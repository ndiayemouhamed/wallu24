import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icone } from './Icone';
import { Texte } from './composants';
import { C, F } from './theme';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const iso = (a: number, m: number, j: number) => new Date(Date.UTC(a, m, j)).toISOString().slice(0, 10);

/**
 * Calendrier d'un mois (lundi en premier), dates AAAA-MM-JJ. Les jours hors de [min, max] sont grisés ;
 * `plage` colore la période du début à la date choisie.
 */
export function Calendrier({ valeur, min, max, plage, surChoix, testID, libelle }: {
  valeur: string;
  min: string;
  max: string;
  plage?: [string, string];
  surChoix: (date: string) => void;
  testID?: string;
  libelle: string;
}) {
  const [affiche, setAffiche] = useState(() => valeur.slice(0, 7));
  const [a, m] = affiche.split('-').map(Number);
  const premier = new Date(Date.UTC(a, m - 1, 1));
  const decalage = (premier.getUTCDay() + 6) % 7; // lundi = 0
  const nbJours = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const cases: (string | null)[] = [...Array(decalage).fill(null), ...Array.from({ length: nbJours }, (_, i) => iso(a, m - 1, i + 1))];
  while (cases.length % 7) cases.push(null);
  const semaines = Array.from({ length: cases.length / 7 }, (_, i) => cases.slice(i * 7, i * 7 + 7));

  const avant = iso(a, m - 2, 1).slice(0, 7);
  const apres = iso(a, m, 1).slice(0, 7);
  const peutAvant = avant >= min.slice(0, 7);
  const peutApres = apres <= max.slice(0, 7);

  return (
    <View testID={testID} style={{ gap: 6 }} accessibilityLabel={libelle}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable testID={testID && `${testID}-avant`} accessibilityRole="button" accessibilityLabel="Mois précédent" accessibilityState={{ disabled: !peutAvant }}
          disabled={!peutAvant} onPress={() => setAffiche(avant)} style={[s.fleche, !peutAvant && { opacity: 0.3 }]}>
          <View style={{ transform: [{ rotate: '180deg' }] }}><Icone nom="chevron" taille={20} couleur={C.bleu} epaisseur={2.4} /></View>
        </Pressable>
        <Texte accessibilityRole="header" style={{ fontSize: 15, fontFamily: F.tresGras, color: C.bleu }}>{`${MOIS[m - 1]} ${a}`}</Texte>
        <Pressable testID={testID && `${testID}-apres`} accessibilityRole="button" accessibilityLabel="Mois suivant" accessibilityState={{ disabled: !peutApres }}
          disabled={!peutApres} onPress={() => setAffiche(apres)} style={[s.fleche, !peutApres && { opacity: 0.3 }]}>
          <Icone nom="chevron" taille={20} couleur={C.bleu} epaisseur={2.4} />
        </Pressable>
      </View>
      <View style={s.ligne} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {JOURS.map((j, i) => <Texte key={i} style={s.entete}>{j}</Texte>)}
      </View>
      <View>
        {semaines.map((semaine, i) => (
          <View key={i} style={s.ligne}>
            {semaine.map((d, k) => {
              if (!d) return <View key={k} style={s.case} />;
              const possible = d >= min && d <= max;
              const choisie = d === valeur;
              const dansPlage = !!plage && d >= plage[0] && d <= plage[1];
              const jour = Number(d.slice(8));
              return (
                <Pressable key={d} testID={testID && `${testID}-${d}`} disabled={!possible} onPress={() => surChoix(d)}
                  accessibilityRole="button" accessibilityState={{ selected: choisie, disabled: !possible }}
                  accessibilityLabel={`${JOURS_LONGS[k]} ${jour} ${MOIS[m - 1]} ${a}`}
                  style={[s.case, dansPlage && { backgroundColor: C.lavande }]}>
                  <View style={[s.rond, choisie && { backgroundColor: C.bleu }]}>
                    <Texte style={{ fontSize: 14, fontFamily: choisie ? F.tresGras : F.demi, color: choisie ? C.blanc : possible ? C.encre : '#C3C6D0' }}>{String(jour)}</Texte>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fleche: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ligne: { flexDirection: 'row' },
  entete: { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 12, fontFamily: F.gras, color: C.gris },
  case: { flex: 1, minWidth: 0, height: 42, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
