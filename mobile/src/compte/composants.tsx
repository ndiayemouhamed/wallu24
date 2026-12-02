import { router } from 'expo-router';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, type NomIcone } from '../ui/Icone';
import { Texte } from '../ui/composants';
import { C, F } from '../ui/theme';
import { useEtroit, V3 } from '../ui/v3';

/** Pièces des écrans « Paramètres du compte » (canevas, rangée « Proposition V4 · paramètres du compte »). */

export const FOND = '#F5F6FB';
export const GRIS = '#5B5F6E';
export const CADRE = '#E6E8F0';

/** Couleur de chaque famille de lignes : pastille teintée, trait foncé. */
export const TEINTES = {
  bleu: { fond: V3.lavande, trait: V3.bleu },
  orange: { fond: '#FFEDE3', trait: '#B8460E' },
  turquoise: { fond: '#E0F4F1', trait: '#00796F' },
  violet: { fond: '#F1E8FB', trait: '#6A2FB0' },
  rouge: { fond: '#FDEAEA', trait: '#B02E2E' },
  vert: { fond: '#E3F5EA', trait: '#17663D' },
} as const;
export type Teinte = keyof typeof TEINTES;

export function Pastille({ icone, teinte, taille = 40, rond }: { icone: NomIcone; teinte: Teinte; taille?: number; rond?: boolean }) {
  const t = TEINTES[teinte];
  return (
    <View style={{ width: taille, height: taille, borderRadius: rond ? taille / 2 : 12, backgroundColor: t.fond, alignItems: 'center', justifyContent: 'center' }}>
      <Icone nom={icone} taille={Math.round(taille * 0.5)} couleur={t.trait} epaisseur={1.8} />
    </View>
  );
}

/** Écran secondaire : en-tête bleu (retour, titre centré) et carte blanche arrondie, pied facultatif. */
export function EcranCompte({ titre, pied, children }: { titre: string; pied?: ReactNode; children: ReactNode }) {
  const marges = useSafeAreaInsets();
  const etroit = useEtroit();
  return (
    <View style={{ flex: 1, backgroundColor: V3.bleu }}>
      <View style={[s.entete, { paddingTop: marges.top + 8 }]}>
        <Pressable testID="retour-parametres" accessibilityRole="button" accessibilityLabel="Retour aux paramètres" onPress={() => router.back()} style={s.bouton}>
          <Icone nom="retour" taille={24} couleur={C.blanc} epaisseur={2.2} />
        </Pressable>
        <Texte accessibilityRole="header" numberOfLines={2} style={s.titre}>{titre}</Texte>
        <View style={s.bouton} />
      </View>
      <View style={s.carte}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: etroit ? 14 : 20, paddingTop: 22, paddingBottom: pied ? 16 : Math.max(marges.bottom, 16) + 16, gap: 16 }}>
          {children}
        </ScrollView>
        {pied && <View style={[s.pied, { paddingBottom: Math.max(marges.bottom, 16) + 10 }]}>{pied}</View>}
      </View>
    </View>
  );
}

/** Grande pastille ronde, titre et phrase d'explication, centrés. */
export function Heros({ icone, teinte, titre, texte }: { icone: NomIcone; teinte: Teinte; titre: string; texte?: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 8 }}>
      <Pastille icone={icone} teinte={teinte} taille={76} rond />
      <Texte accessibilityRole="header" style={{ fontSize: 20, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>{titre}</Texte>
      {texte && <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris, textAlign: 'center' }}>{texte}</Texte>}
    </View>
  );
}

/** Titre gris d'une section. */
export function Intertitre({ children }: { children: string }) {
  return <Texte accessibilityRole="header" style={{ fontSize: 13, fontFamily: F.gras, color: GRIS, marginHorizontal: 4 }}>{children}</Texte>;
}

/** Carte blanche de lignes séparées par un filet. */
export function Groupe({ titre, children, bordure }: { titre?: string; children: ReactNode; bordure?: boolean }) {
  const lignes = Children.toArray(children);
  return (
    <View style={{ gap: 8 }}>
      {titre && <Intertitre>{titre}</Intertitre>}
      <View style={[s.groupe, bordure && { borderWidth: 1, borderColor: CADRE }]}>
        {lignes.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={s.filet} />}
            {l}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/** Pastille « Bientôt » des actions qui attendent le backend. */
export function PastilleBientot() {
  return <View style={s.bientot}><Texte style={{ fontSize: 11, fontFamily: F.gras, color: GRIS }}>Bientôt</Texte></View>;
}

/** Ligne : pastille, titre, sous-titre, chevron (ou « Bientôt » si `surAppui` manque). */
export function Ligne({ icone, teinte, titre, sousTitre, surAppui, testID, couleurTitre, droite, coche, inactif = 'bientôt disponible' }: {
  icone: NomIcone; teinte: Teinte; titre: string; sousTitre?: string; surAppui?: () => void; testID?: string; couleurTitre?: string; droite?: ReactNode;
  /** Ligne-interrupteur : état coché ou non. */
  coche?: boolean;
  /** Ce que la lecture d'écran annonce quand la ligne est inactive. */
  inactif?: string;
}) {
  const contenu = (
    <>
      <Pastille icone={icone} teinte={teinte} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texte style={{ fontSize: 15, fontFamily: F.gras, color: surAppui ? couleurTitre ?? C.encre : GRIS }}>{titre}</Texte>
        {sousTitre && <Texte style={{ fontSize: 12, color: GRIS }}>{sousTitre}</Texte>}
      </View>
      {droite ?? (surAppui ? <Icone nom="chevron" taille={18} couleur="#8A8E9C" epaisseur={2.2} /> : <PastilleBientot />)}
    </>
  );
  if (!surAppui) {
    return <View testID={testID} accessible accessibilityLabel={`${titre}, ${inactif}`} accessibilityState={{ disabled: true }} style={s.ligne}>{contenu}</View>;
  }
  return (
    <Pressable testID={testID} accessibilityRole={coche === undefined ? 'button' : 'switch'} accessibilityState={coche === undefined ? undefined : { checked: coche }}
      accessibilityLabel={sousTitre ? `${titre}. ${sousTitre}` : titre} onPress={surAppui}
      style={({ pressed }) => [s.ligne, pressed && { backgroundColor: FOND }]}>
      {contenu}
    </Pressable>
  );
}

/** Encadré jaune « bientôt disponible ». */
export function AvisBientot({ children, testID }: { children: string; testID?: string }) {
  return (
    <View testID={testID} style={s.avis}>
      <Icone nom="horloge" taille={20} couleur={V3.jauneTexte} epaisseur={2} />
      <Texte style={{ flex: 1, fontSize: 13, lineHeight: 18, color: V3.jauneTexte }}>{children}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 16 },
  bouton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  titre: { flex: 1, color: C.blanc, fontSize: 16, fontFamily: F.gras, textAlign: 'center' },
  carte: { flex: 1, backgroundColor: C.blanc, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  pied: { gap: 10, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.ligne, backgroundColor: C.blanc },
  groupe: { backgroundColor: C.blanc, borderRadius: 18, overflow: 'hidden' },
  filet: { height: 1, backgroundColor: '#EEF0F6', marginLeft: 68 },
  ligne: { minHeight: 64, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  bientot: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#EEF0F6', justifyContent: 'center' },
  avis: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: V3.jaune },
});
