import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './composants';
import { C, F } from './theme';

export function Champ({ libelle, erreur, children }: { libelle: string; erreur?: string | null; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{libelle}</Texte>
      <View style={[s.champ, !!erreur && s.champErreur]}>{children}</View>
      {!!erreur && (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Icone nom="alerte" taille={16} couleur={C.rouge} epaisseur={2.2} />
          <Texte style={{ flex: 1, fontSize: 13, fontFamily: F.gras, color: C.rouge }}>{erreur}</Texte>
        </View>
      )}
    </View>
  );
}

export function Chargement({ libelle }: { libelle: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: C.blanc }}>
      <ActivityIndicator color={C.bleu} size="large" accessibilityLabel={libelle} />
      <Texte style={{ color: C.gris }}>{libelle}</Texte>
    </View>
  );
}

/** Ligne « libellé … valeur » d'un récapitulatif. */
export function LigneMontant({ libelle, valeur, fort, testID }: { libelle: string; valeur: string; fort?: boolean; testID?: string }) {
  return (
    <View style={s.ligne}>
      <Texte style={{ flex: 1, fontSize: fort ? 17 : 14, fontFamily: fort ? F.tresGras : F.normal, color: fort ? C.bleu : C.gris }}>{libelle}</Texte>
      <Texte testID={testID} style={{ fontSize: fort ? 22 : 15, fontFamily: fort ? F.tresGras : F.gras, color: fort ? C.bleu : C.encre }}>{valeur}</Texte>
    </View>
  );
}

export function Encart({ icone, couleur = C.bleu, fond = C.lavande, children }: { icone: NomIcone; couleur?: string; fond?: string; children: ReactNode }) {
  return (
    <View style={[s.encart, { backgroundColor: fond }]}>
      <Icone nom={icone} taille={20} couleur={couleur} epaisseur={2.2} />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export const stylesSaisie = StyleSheet.create({
  saisie: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: F.gras, color: C.encre, paddingVertical: 12 },
});

const s = StyleSheet.create({
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  encart: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 14 },
});
