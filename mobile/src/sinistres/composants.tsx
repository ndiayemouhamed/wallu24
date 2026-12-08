import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { Contrat } from '../api/client';
import { Icone, type NomIcone } from '../ui/Icone';
import { Morceaux, Texte } from '../ui/composants';
import { C, ECHELLE_MAX, F } from '../ui/theme';
import { LogoCompagnie, nomCourt, Plaque, useEtroit, V3 } from '../ui/v3';
import { ZONES_DESSIN, type Zone } from './outils';

const ORANGE_CLAIR = '#FFF4EE';

/** Trois segments orange (« Étape 2 sur 3 »). */
export function EtapesSinistre({ etape }: { etape: 1 | 2 | 3 }) {
  return (
    <View style={{ gap: 6 }}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={`Étape ${etape} sur 3`} style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3].map((i) => <View key={i} style={[s.segment, { backgroundColor: i <= etape ? C.orange : C.ligne }]} />)}
      </View>
      <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.gris }}>{`Étape ${etape} sur 3`}</Texte>
    </View>
  );
}

/** Rappel du contrat : ce que l'application sait déjà et ne demande pas. */
export function CarteContratSinistre({ contrat, moto = false }: { contrat: Contrat; moto?: boolean }) {
  return (
    <View style={s.contrat}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LogoCompagnie code={contrat.compagnie.code} largeur={56} hauteur={42} />
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>{nomCourt(contrat.compagnie.nom)}</Texte>
          <Plaque numero={contrat.vehicule.immatriculation} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icone nom="coche" taille={16} couleur={C.vert} epaisseur={2.6} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Morceaux parties={[`Déjà rempli : vous, ${moto ? 'la moto' : 'la voiture'}, le contrat`, contrat.numero]} separateur=" " style={{ fontSize: 12, fontFamily: F.gras, color: C.vert }} />
        </View>
      </View>
    </View>
  );
}

export function TitreQuestion({ children, sous }: { children: string; sous?: string }) {
  return (
    <View style={{ marginTop: 6, gap: 2 }}>
      <Texte accessibilityRole="header" style={{ fontSize: 16, fontFamily: F.tresGras, color: V3.bleu }}>{children}</Texte>
      {sous && <Texte style={{ fontSize: 12, fontFamily: F.demi, color: C.gris }}>{sous}</Texte>}
    </View>
  );
}

type Choix<T> = { code: T; libelle: string; icone: NomIcone; couleur: string };

/** Grille de grandes tuiles à pictogramme (rangées complètes) ; la tuile choisie a un bord orange et une coche. */
export function Tuiles<T extends string | boolean>({ choix, valeur, surChoix, colonnes = 3, enLigne, centre, hauteur = 88, multiple, prefixe, erreur }: {
  choix: Choix<T>[]; valeur: T | T[] | null; surChoix: (v: T) => void; colonnes?: number; enLigne?: boolean; centre?: boolean; hauteur?: number;
  multiple?: boolean; prefixe: string; erreur?: string;
}) {
  const choisi = (v: T) => (Array.isArray(valeur) ? valeur.includes(v) : valeur === v);
  const etroit = useEtroit();
  return (
    <View style={{ gap: 4 }}>
      <View accessibilityRole={multiple ? undefined : 'radiogroup'} style={s.grille}>
        {choix.map((c) => {
          const actif = choisi(c.code);
          return (
            <Pressable key={String(c.code)} testID={`${prefixe}-${String(c.code)}`} onPress={() => surChoix(c.code)}
              accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={multiple ? { checked: actif } : { selected: actif }} accessibilityLabel={c.libelle}
              style={({ pressed }) => [s.tuile, {
                flexBasis: `${Math.floor(90 / colonnes)}%`, flexGrow: 1, minHeight: hauteur,
                flexDirection: enLigne ? 'row' : 'column', justifyContent: enLigne && !centre ? 'flex-start' : 'center', paddingLeft: enLigne && !centre ? (etroit ? 8 : 12) : 4,
              }, etroit && enLigne && { gap: 6 }, actif ? s.tuileActive : !!erreur && s.tuileErreur, pressed && { opacity: 0.85 }]}>
              {actif && <View style={s.coche}><Icone nom="coche" taille={13} couleur={C.blanc} epaisseur={3} /></View>}
              <View style={[s.picto, { backgroundColor: c.couleur }, enLigne && { width: etroit ? 28 : 34, height: etroit ? 28 : 34 }]}>
                <Icone nom={c.icone} taille={enLigne ? (etroit ? 17 : 20) : 24} couleur={C.blanc} epaisseur={2} />
              </View>
              <Texte maxFontSizeMultiplier={1.1} style={{ fontSize: etroit ? 11 : 12, fontFamily: F.tresGras, textAlign: enLigne ? 'left' : 'center', flexShrink: 1 }}>{c.libelle}</Texte>
            </Pressable>
          );
        })}
      </View>
      {!!erreur && <Texte style={s.erreur}>{erreur}</Texte>}
    </View>
  );
}

const OUI_NON: Choix<boolean>[] = [
  { code: true, libelle: 'Oui', icone: 'coche', couleur: C.vert },
  { code: false, libelle: 'Non', icone: 'interdit', couleur: '#6B6F7E' },
];
export function OuiNon({ valeur, surChoix, prefixe, erreur }: { valeur: boolean | null; surChoix: (v: boolean) => void; prefixe: string; erreur?: string }) {
  return <Tuiles choix={OUI_NON} valeur={valeur} surChoix={surChoix} colonnes={2} hauteur={60} enLigne centre prefixe={prefixe} erreur={erreur} />;
}

/** Case de saisie de la maquette : pictogramme, petit libellé, valeur en gras. */
export function Case({ icone, libelle, requis, erreur, ...saisie }: { icone: NomIcone; libelle: string; requis?: boolean; erreur?: string } & TextInputProps) {
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 4 }}>
      <View style={[s.case, !!erreur && s.caseErreur]}>
        <Icone nom={icone} taille={22} couleur={V3.bleu} epaisseur={2} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texte style={{ fontSize: 12, color: C.gris }}>{libelle}{requis && <Texte style={{ fontSize: 12, color: '#B00020' }}>*</Texte>}</Texte>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} accessibilityLabel={libelle} placeholderTextColor="#8A8E99" style={s.saisie} {...saisie} />
        </View>
      </View>
      {!!erreur && <Texte style={s.erreur}>{erreur}</Texte>}
    </View>
  );
}

/** Deux cases côte à côte ; l'une sous l'autre quand l'écran est trop étroit (petit Android, grand texte). */
export function Deux({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {Children.toArray(children).map((c, i) => <View key={i} style={{ flexGrow: 1, flexBasis: 165, minWidth: 0 }}>{c}</View>)}
    </View>
  );
}

/** Vue de dessus de la voiture, ou de la moto si `moto` ; les côtés choisis passent en orange. */
export function DessinVoiture({ zones, surChoix, moto = false }: { zones: Zone[]; surChoix: (z: Zone) => void; moto?: boolean }) {
  const a = (z: Zone) => zones.includes(z);
  const position: Record<string, object> = {
    AVANT: { top: 0, alignSelf: 'center' }, ARRIERE: { bottom: 0, alignSelf: 'center' },
    GAUCHE: { left: 0, top: 105 }, DROITE: { right: 0, top: 105 },
  };
  return (
    <View style={{ height: 250, marginHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}>
      {moto ? (
        <Svg testID="dessin-moto" width={96} height={170} viewBox="0 0 96 170">
          <Rect x={39} y={6} width={18} height={40} rx={9} fill="#3A3F55" stroke={V3.bleu} strokeWidth={2} />
          <Rect x={39} y={124} width={18} height={40} rx={9} fill="#3A3F55" stroke={V3.bleu} strokeWidth={2} />
          <Path d="M14 40 Q48 30 82 40" fill="none" stroke={V3.bleu} strokeWidth={4} strokeLinecap="round" />
          <Rect x={8} y={34} width={12} height={8} rx={4} fill="#DCE9F5" stroke={V3.bleu} strokeWidth={2} />
          <Rect x={76} y={34} width={12} height={8} rx={4} fill="#DCE9F5" stroke={V3.bleu} strokeWidth={2} />
          <Rect x={29} y={48} width={38} height={38} rx={17} fill="#DCE9F5" stroke={V3.bleu} strokeWidth={2.5} />
          <Rect x={33} y={84} width={30} height={46} rx={13} fill={C.blanc} stroke={V3.bleu} strokeWidth={2.5} />
          {a('AVANT') && <Path d="M30 22 Q48 -2 66 22" fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
          {a('ARRIERE') && <Path d="M30 148 Q48 172 66 148" fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
          {a('GAUCHE') && <Path d="M22 56 L22 122" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
          {a('DROITE') && <Path d="M74 56 L74 122" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
        </Svg>
      ) : (
        <Svg testID="dessin-voiture" width={96} height={170} viewBox="0 0 96 170">
          <Rect x={8} y={6} width={80} height={158} rx={30} fill={C.blanc} stroke={V3.bleu} strokeWidth={3} />
          <Rect x={20} y={42} width={56} height={30} rx={8} fill="#DCE9F5" stroke={V3.bleu} strokeWidth={2} />
          <Rect x={22} y={80} width={52} height={40} rx={6} fill={C.blanc} stroke={V3.bleu} strokeWidth={2} />
          <Rect x={20} y={126} width={56} height={22} rx={7} fill="#DCE9F5" stroke={V3.bleu} strokeWidth={2} />
          {a('AVANT') && <Path d="M8 22 Q48 0 88 22 L88 34 Q48 22 8 34Z" fill="#FFE1D2" stroke={C.orange} strokeWidth={2} />}
          {a('ARRIERE') && <Path d="M8 148 Q48 170 88 148 L88 136 Q48 148 8 136Z" fill="#FFE1D2" stroke={C.orange} strokeWidth={2} />}
          {a('GAUCHE') && <Path d="M8 50 L8 120" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
          {a('DROITE') && <Path d="M88 50 L88 120" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
        </Svg>
      )}
      {ZONES_DESSIN.map((z) => (
        <Pressable key={z.code} testID={`zone-${z.code}`} accessibilityRole="checkbox" accessibilityState={{ checked: a(z.code) }} accessibilityLabel={z.libelle}
          onPress={() => surChoix(z.code)} style={[s.zone, position[z.code], a(z.code) ? s.zoneActive : null]}>
          {a(z.code) && <Icone nom="coche" taille={14} couleur={C.blanc} epaisseur={3} />}
          <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: a(z.code) ? C.blanc : C.encre }}>{z.libelle}</Texte>
        </Pressable>
      ))}
    </View>
  );
}

export const stylesSinistre = StyleSheet.create({
  encadre: { gap: 10, padding: 12, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: V3.pointille },
  ajouter: { minHeight: 52, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: V3.pointille, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});

const s = StyleSheet.create({
  segment: { flex: 1, height: 6, borderRadius: 999 },
  contrat: { gap: 10, padding: 14, borderRadius: 18, backgroundColor: V3.lavande },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tuile: { borderRadius: 16, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 4 },
  tuileActive: { borderWidth: 2, borderColor: C.orange, backgroundColor: ORANGE_CLAIR },
  tuileErreur: { borderColor: C.rouge },
  coche: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  picto: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  case: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 6, paddingHorizontal: 14, borderWidth: 1, borderColor: C.ligne, borderRadius: 14 },
  caseErreur: { borderColor: C.rouge, borderWidth: 2, backgroundColor: C.rougeChamp },
  saisie: { flexShrink: 1, minWidth: 0, padding: 0, fontSize: 16, fontFamily: F.gras, color: C.encre },
  erreur: { fontSize: 12, fontFamily: F.gras, color: C.rouge },
  zone: { position: 'absolute', height: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: V3.pointille, backgroundColor: C.blanc, flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoneActive: { backgroundColor: C.orange, borderColor: C.orange, borderWidth: 2 },
});
