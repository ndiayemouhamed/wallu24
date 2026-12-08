import { Fragment, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, Picto, type NomIcone, type NomPicto } from './Icone';
import { C, ECHELLE_MAX, F } from './theme';

export function Texte({ style, ...p }: TextProps) {
  return <Text maxFontSizeMultiplier={ECHELLE_MAX} {...p} style={[{ fontFamily: F.normal, color: C.encre, fontSize: 15 }, style]} />;
}

/**
 * Texte fait de morceaux qui ne se coupent jamais (plaque, numéro de contrat…) : la ligne passe
 * à la suivante entre deux morceaux, pas au trait d'union d'une plaque « DK-5678-KL ».
 */
export function Morceaux({ parties, separateur = ' · ', style }: { parties: string[]; separateur?: string; style?: TextProps['style'] }) {
  return (
    <View accessible accessibilityLabel={parties.join(separateur)} style={{ flexDirection: 'row', flexWrap: 'wrap', minWidth: 0 }}>
      {parties.map((p, i) => (
        // Le séparateur est un texte à part, avec une marge : iOS supprime l'espace en fin de morceau (« Accident ·AB »).
        <Fragment key={i}>
          <Texte numberOfLines={/\s/.test(p.trim()) ? undefined : 1} style={[style, { flexShrink: 1 }]}>{p}</Texte>
          {i < parties.length - 1 && (
            <Texte style={[style, separateur.trim() !== separateur && { marginHorizontal: 4 }]}>{separateur.trim() || separateur}</Texte>
          )}
        </Fragment>
      ))}
    </View>
  );
}

type Bouton = { libelle: string; surAppui: () => void; icone?: NomIcone; desactive?: boolean; testID?: string };

export function BoutonPrincipal({ libelle, surAppui, icone, desactive, testID }: Bouton) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!desactive }} disabled={desactive} onPress={surAppui}
      style={({ pressed }) => [s.principal, desactive && s.principalInactif, pressed && { opacity: 0.85 }]}>
      {icone && <Icone nom={icone} taille={24} couleur={desactive ? '#5B5E66' : C.blanc} epaisseur={2.2} />}
      <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[s.principalTexte, desactive && { color: '#5B5E66' }]}>{libelle}</Texte>
    </Pressable>
  );
}

export function BoutonSecondaire({ libelle, surAppui, icone, testID }: Bouton) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={surAppui} style={({ pressed }) => [s.secondaire, pressed && { opacity: 0.85 }]}>
      {icone && <Icone nom={icone} taille={22} couleur={C.bleu} epaisseur={2} />}
      <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={s.secondaireTexte}>{libelle}</Texte>
    </Pressable>
  );
}

/** En-tête bleu des écrans H01 et H03 : retour, titre, fermer (retour à l'accueil). */
export function EnteteBleu({ titre, surRetour, surFermer }: { titre: string; surRetour: () => void; surFermer: () => void }) {
  const marges = useSafeAreaInsets();
  return (
    <View style={[s.enteteBleu, { paddingTop: marges.top + 12 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={surRetour} style={s.iconeBouton} hitSlop={4}>
        <Icone nom="retour" taille={24} couleur={C.blanc} epaisseur={2.2} />
      </Pressable>
      <Texte accessibilityRole="header" style={s.enteteTitre}>{titre}</Texte>
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={surFermer} style={s.iconeBouton} hitSlop={4}>
        <Icone nom="fermer" taille={22} couleur={C.blanc} epaisseur={2.4} />
      </Pressable>
    </View>
  );
}

/** Carte blanche à coins arrondis posée sur le fond bleu, avec un pied fixe. */
export function CarteBlanche({ children, pied }: { children: ReactNode; pied?: ReactNode }) {
  const marges = useSafeAreaInsets();
  return (
    <View style={s.carte}>
      <ScrollView contentContainerStyle={[s.carteContenu, !pied && { paddingBottom: Math.max(marges.bottom, 16) + 12 }]}>{children}</ScrollView>
      {pied && <View style={[s.carteBas, { paddingBottom: Math.max(marges.bottom, 16) + 8 }]}>{pied}</View>}
    </View>
  );
}

/** Les trois étapes de la simulation (H01, H03). */
export function Onglets({ actif }: { actif: 0 | 1 | 2 }) {
  const t = ['Déclaration', 'Les garanties', 'Les offres'];
  return (
    <View style={s.onglets} accessibilityLabel={`Étape ${actif + 1} sur 3 : ${t[actif]}`}>
      {t.map((l, i) => (
        <View key={l} style={[s.onglet, { borderBottomColor: i === actif ? C.orange : C.boutonGris }]}>
          <Texte style={{ fontSize: 12, fontFamily: i === actif ? F.gras : F.normal, color: i === actif ? C.encre : C.gris, textAlign: 'center' }}>{l}</Texte>
        </View>
      ))}
    </View>
  );
}

/** Ligne de choix : pictogramme, titre, sous-titre, flèche ou pastille « Bientôt ». */
export function LigneChoix({ picto, titre, sousTitre, surAppui, actif = true }: { picto: NomPicto; titre: string; sousTitre: string; surAppui?: () => void; actif?: boolean }) {
  const contenu = (
    <>
      <View style={[s.carrePicto, !actif && { backgroundColor: C.inactif }]}><Picto nom={picto} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <Texte style={{ fontSize: 15, fontFamily: F.tresGras, color: actif ? C.encre : C.gris }}>{titre}</Texte>
        <Texte style={{ fontSize: 12, lineHeight: 16, color: C.gris }}>{sousTitre}</Texte>
      </View>
      {actif ? (
        <View style={s.rondFleche}><Icone nom="fleche" taille={16} couleur={C.bleu} epaisseur={2.4} /></View>
      ) : (
        <View style={s.bientot}><Texte style={{ fontSize: 11, fontFamily: F.gras, color: C.gris }}>Bientôt</Texte></View>
      )}
    </>
  );
  return actif ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${titre}. ${sousTitre}`} onPress={surAppui} style={({ pressed }) => [s.ligne, pressed && { backgroundColor: C.doux }]}>{contenu}</Pressable>
  ) : (
    <View accessible accessibilityLabel={`${titre}, bientôt disponible`} accessibilityState={{ disabled: true }} style={s.ligne}>{contenu}</View>
  );
}

/** En-tête blanc : retour, titre et, si demandé, bouton « Accueil » à droite. */
export function EnteteSimple({ titre, surRetour, surAccueil }: { titre: string; surRetour: () => void; surAccueil?: () => void }) {
  const marges = useSafeAreaInsets();
  return (
    <View style={[s.barre, { paddingTop: marges.top + 8, paddingBottom: 4 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={surRetour} style={s.iconeBouton}>
        <Icone nom="retour" taille={24} couleur={C.encre} epaisseur={2.2} />
      </Pressable>
      <Texte style={{ flex: 1, fontSize: 15, fontFamily: F.demi, color: C.gris }}>{titre}</Texte>
      {surAccueil && (
        <Pressable testID="accueil" accessibilityRole="button" accessibilityLabel="Retour à l'accueil" onPress={surAccueil} style={s.iconeBouton}>
          <Icone nom="maison" taille={24} couleur={C.bleu} epaisseur={2.1} />
        </Pressable>
      )}
    </View>
  );
}

/** Barre des étapes V3 : retour, segments, « 1/3 ». */
export function BarreEtapes({ etape, libelle, surRetour }: { etape: number; libelle: string; surRetour: () => void }) {
  const marges = useSafeAreaInsets();
  return (
    <View style={[s.barre, { paddingTop: marges.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={surRetour} style={s.iconeBouton}>
        <Icone nom="retour" taille={24} couleur={C.encre} epaisseur={2.2} />
      </Pressable>
      <View accessibilityRole="progressbar" accessibilityLabel={libelle} accessibilityValue={{ min: 1, max: 3, now: etape }} style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
        {[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 4, backgroundColor: i < etape ? C.bleu : C.ligne }} />)}
      </View>
      <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.gris, paddingHorizontal: 8 }}>{etape}/3</Texte>
    </View>
  );
}

/** Tuile à choix unique, avec pictogramme et coche quand elle est choisie. */
export function Tuile({ libelle, choisie, surAppui, children, erreur, testID }: { libelle: string; choisie: boolean; surAppui: () => void; children: ReactNode; erreur?: boolean; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="radio" accessibilityState={{ checked: choisie }} accessibilityLabel={libelle} onPress={surAppui}
      style={[s.tuile, choisie && s.tuileChoisie, erreur && !choisie && { borderColor: C.rouge }]}>
      {choisie && <View style={s.coche}><Icone nom="coche" taille={13} couleur={C.blanc} epaisseur={3.2} /></View>}
      {children}
      <Texte style={{ fontFamily: F.gras, fontSize: 14, textAlign: 'center' }}>{libelle}</Texte>
    </Pressable>
  );
}

export function TitreSection({ icone, children }: { icone: NomIcone; children: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={s.titreIcone}><Icone nom={icone} taille={22} couleur={C.bleu} epaisseur={2} /></View>
      <Texte accessibilityRole="header" style={{ fontSize: 16, fontFamily: F.tresGras, color: C.bleu }}>{children}</Texte>
    </View>
  );
}

export function MessageErreur({ children, id }: { children: string; id?: string }) {
  return (
    <View nativeID={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icone nom="alerte" taille={18} couleur={C.rouge} epaisseur={2.2} />
      <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.gras, color: C.rouge }}>{children}</Texte>
    </View>
  );
}

/** Pied blanc fixe des écrans V3 (bouton principal). */
export function Pied({ children }: { children: ReactNode }) {
  const marges = useSafeAreaInsets();
  return <View style={[s.pied, { paddingBottom: Math.max(marges.bottom, 16) + 8 }]}>{children}</View>;
}

const s = StyleSheet.create({
  principal: { height: 58, borderRadius: 16, backgroundColor: C.orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  principalInactif: { backgroundColor: '#D5D7DE' },
  principalTexte: { flexShrink: 1, color: C.blanc, fontSize: 17, fontFamily: F.tresGras },
  secondaire: { height: 54, borderRadius: 16, backgroundColor: C.lavande, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  secondaireTexte: { flexShrink: 1, color: C.bleu, fontSize: 16, fontFamily: F.tresGras },
  enteteBleu: { backgroundColor: C.bleu, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 16 },
  enteteTitre: { color: C.blanc, fontSize: 15, fontFamily: F.demi },
  iconeBouton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  carte: { flex: 1, backgroundColor: C.blanc, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  carteContenu: { padding: 22, paddingBottom: 12, gap: 4 },
  carteBas: { paddingHorizontal: 22, paddingTop: 12 },
  onglets: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  onglet: { flex: 1, paddingBottom: 10, borderBottomWidth: 3 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, borderBottomWidth: 1, borderBottomColor: C.ligne, paddingVertical: 8 },
  carrePicto: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  rondFleche: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  bientot: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#F0F0F5', justifyContent: 'center' },
  barre: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: C.blanc },
  tuile: { flex: 1, minHeight: 104, borderWidth: 1, borderColor: C.ligne, borderRadius: 18, backgroundColor: C.blanc, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 },
  tuileChoisie: { borderWidth: 3, borderColor: C.bleu, backgroundColor: C.lavande },
  coche: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  titreIcone: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  pied: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: C.blanc, borderTopWidth: 1, borderTopColor: C.ligne, gap: 10 },
});
