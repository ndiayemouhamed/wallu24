import qrcode from 'qrcode-generator';
import { useMemo, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { chassisValide } from '../souscription/outils';
import { Pastille } from './Garantie';
import { Icone, Picto, type NomIcone } from './Icone';
import { EnteteBleu, Texte } from './composants';
import { C, F, LARGEUR_ETROITE } from './theme';

/** Vrai sur les écrans étroits (écran externe du Galaxy Z Fold, petits Android). */
export function useEtroit(): boolean {
  return useWindowDimensions().width < LARGEUR_ETROITE;
}

/** Pièces de la maquette V3 (canevas, rangée « mobile ») communes aux écrans de souscription et de contrats. */

export const V3 = {
  bleu: '#141C6B',
  lavande: '#E6E9FF',
  doux: '#F5F6FA',
  gris: '#E3E4E8',
  grisTexte: '#333736',
  jaune: '#FFF4D6',
  jauneTexte: '#6B4E00',
  brun: '#8A5A00',
  vertFond: '#EFFFE6',
  pointille: '#B7BCD8',
} as const;

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });

/** Couleurs des logos de la maquette ; une compagnie inconnue prend le bleu de Walloo24. */
const LOGOS: Record<string, { fond: string; texte: string }> = {
  ALLIANZ: { fond: '#E6EEFF', texte: '#003781' },
  AXA: { fond: '#E6E9FF', texte: '#00008F' },
  NSIA: { fond: '#FFF1E6', texte: '#8A3B00' },
};

/** « Axa Senegal » → « Axa » : le nom court des cartes de la maquette (« Allianz Confort »). */
export function nomCourt(nom: string): string {
  const court = nom.replace(/\s+s[ée]n[ée]gal$/i, '').trim() || nom;
  return court.length <= 4 ? court.toUpperCase() : court; // « Axa » → « AXA », comme les sigles de la maquette
}

/** Écran à en-tête bleu et carte blanche arrondie (Devis, Pièces, Mes contrats, Mon contrat…). */
export function EcranCarte({ titre, surRetour, surFermer, pied, children, gap = 12 }: {
  titre: string; surRetour: () => void; surFermer: () => void; pied?: ReactNode; children: ReactNode; gap?: number;
}) {
  const marges = useSafeAreaInsets();
  const etroit = useEtroit();
  return (
    <View style={{ flex: 1, backgroundColor: V3.bleu }}>
      <EnteteBleu titre={titre} surRetour={surRetour} surFermer={surFermer} />
      <View style={s.carte}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: etroit ? 14 : 18, paddingTop: 20, paddingBottom: pied ? 14 : Math.max(marges.bottom, 16) + 14, gap }}>{children}</ScrollView>
        {pied && <View style={[s.pied, etroit && { gap: 8, paddingHorizontal: 14 }, { paddingBottom: Math.max(marges.bottom, 16) + 10 }]}>{pied}</View>}
      </View>
    </View>
  );
}

/** Plaque d'immatriculation (cadre noir, chiffres à chasse fixe). */
export function Plaque({ numero, grand, etiree }: { numero: string; grand?: boolean; etiree?: boolean }) {
  return (
    <View style={[s.plaque, grand && { height: 32 }, etiree && { alignSelf: 'stretch' }]} accessible accessibilityLabel={`${chassisValide(numero) ? 'Châssis' : 'Plaque'} ${numero}`}>
      <Texte style={{ fontFamily: MONO, fontWeight: '800', fontSize: grand ? 16 : 14, letterSpacing: 1, color: C.encre }}>{numero}</Texte>
    </View>
  );
}

export function LogoCompagnie({ code, largeur = 52, hauteur = 40 }: { code: string; largeur?: number; hauteur?: number }) {
  const l = LOGOS[code] ?? { fond: V3.lavande, texte: V3.bleu };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Logo ${code}`}
      style={[s.logo, { width: largeur, height: hauteur, backgroundColor: l.fond }]}>
      <Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: l.texte }}>{code}</Texte>
    </View>
  );
}

/** Catégorie 5 : moto, scooter ou triporteur (devis, contrat, véhicule). */
export function estVehiculeMoto(v: { categorie?: number | null } | null | undefined): boolean {
  return v?.categorie === 5;
}

/** Carré bleu avec le véhicule (pictogramme des branches) : la voiture, ou la moto. */
export function CarreVoiture({ taille = 44, moto = false }: { taille?: number; moto?: boolean }) {
  return <View style={[s.carreVoiture, { width: taille, height: taille }]}><Picto nom={moto ? 'moto' : 'auto'} taille={Math.round(taille * 0.59)} /></View>;
}

/** Pastille arrondie « Commence demain », « Prix garanti encore 18 min »… */
export function Badge({ libelle, icone = 'horloge', fond, couleur, testID }: { libelle: string; icone?: NomIcone; fond: string; couleur: string; testID?: string }) {
  return (
    <View testID={testID} style={[s.badge, { backgroundColor: fond }]}>
      <Icone nom={icone} taille={15} couleur={couleur} epaisseur={2.2} />
      <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: couleur }}>{libelle}</Texte>
    </View>
  );
}

/** Dates de début et de fin, et part de la période écoulée. */
export function Periode({ debut, fin, part, couleur = V3.bleu }: { debut: string; fin: string; part: number; couleur?: string }) {
  const pourcent = Math.round(Math.min(1, Math.max(0, part)) * 100);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Texte style={s.date}>{debut}</Texte>
        <Texte style={s.date}>{fin}</Texte>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={`Période écoulée à ${pourcent} %`} style={s.barre}>
        <View style={{ width: `${pourcent}%`, height: '100%', borderRadius: 999, backgroundColor: couleur }} />
      </View>
    </View>
  );
}

/** Garanties en carrés de couleur, avec leur nom (et le montant) en dessous. */
export function Protections({ lignes, montants, taille = 44 }: { lignes: { garantie: { code: string; libelle: string }; montant?: number }[]; montants?: boolean; taille?: number }) {
  const etroit = useEtroit();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {lignes.map((l) => (
        <View key={l.garantie.code} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <Pastille code={l.garantie.code} taille={taille} />
          <Texte maxFontSizeMultiplier={1} style={{ fontSize: etroit ? 10 : 11, fontFamily: F.gras, textAlign: 'center' }}>{l.garantie.libelle}</Texte>
          {montants && l.montant != null && <Texte numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 12, fontFamily: F.gras, color: C.gris }}>{`${l.montant.toLocaleString('fr-FR').replace(/\s/g, ' ')} F`}</Texte>}
        </View>
      ))}
    </View>
  );
}

/** Bouton arrondi en pilule des pieds V3 (« FERMER », « PAYER », « RETOUR », « CONTINUER »). */
export function BoutonPilule({ libelle, icone, surAppui, ton = 'orange', desactive, flex = 1, testID }: {
  libelle: string; icone?: NomIcone; surAppui: () => void; ton?: 'orange' | 'gris' | 'bleu'; desactive?: boolean; flex?: number; testID?: string;
}) {
  const fond = desactive ? V3.gris : ton === 'orange' ? C.orange : ton === 'bleu' ? V3.bleu : V3.gris;
  const texte = desactive ? '#6B6E75' : ton === 'gris' ? V3.grisTexte : C.blanc;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!desactive }} disabled={desactive} onPress={surAppui}
      style={({ pressed }) => [s.pilule, { flex, backgroundColor: fond }, pressed && { opacity: 0.85 }]}>
      {icone && !desactive && <Icone nom={icone} taille={ton === 'gris' ? 18 : 20} couleur={texte} epaisseur={2.4} />}
      <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 14, fontFamily: F.tresGras, color: texte }}>{libelle}</Texte>
    </Pressable>
  );
}

/** Bouton plein des cartes (« Attestation », « Renouveler », « Payer », « Nouveau prix »). */
export function BoutonCarte({ libelle, icone, surAppui, fond, couleur, flex = 1, hauteur = 46, testID, desactive }: {
  libelle: string; icone?: NomIcone; surAppui: () => void; fond: string; couleur: string; flex?: number; hauteur?: number; testID?: string; desactive?: boolean;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" disabled={desactive} onPress={surAppui}
      style={({ pressed }) => [s.boutonCarte, { flex, height: hauteur, backgroundColor: fond }, (pressed || desactive) && { opacity: 0.8 }]}>
      {icone && <Icone nom={icone} taille={20} couleur={couleur} epaisseur={2.2} />}
      <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: hauteur > 46 ? 15 : 14, fontFamily: F.tresGras, color: couleur }}>{libelle}</Texte>
    </Pressable>
  );
}

/** Carré d'icône (lavande ou couleur) des listes de documents et de l'historique. */
export function CarreIcone({ icone, fond = V3.lavande, couleur = V3.bleu, taille = 40, rond }: { icone: NomIcone; fond?: string; couleur?: string; taille?: number; rond?: boolean }) {
  return (
    <View style={{ width: taille, height: taille, borderRadius: rond ? taille / 2 : 12, backgroundColor: fond, alignItems: 'center', justifyContent: 'center' }}>
      <Icone nom={icone} taille={Math.round(taille * 0.52)} couleur={couleur} epaisseur={2} />
    </View>
  );
}

/** Encadré d'information (fond gris doux ou jaune). */
export function Note({ icone, children, fond = V3.doux, couleur = V3.bleu, texte = C.encre, taille = 22 }: {
  icone: NomIcone; children: ReactNode; fond?: string; couleur?: string; texte?: string; taille?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: fond }}>
      <Icone nom={icone} taille={taille} couleur={couleur} epaisseur={2} />
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Texte style={{ fontSize: 13, lineHeight: 18, color: texte }}>{children}</Texte> : children}</View>
    </View>
  );
}

/** QR code (modules noirs sur fond blanc), pour l'attestation. */
export function CodeQr({ valeur, taille = 168 }: { valeur: string; taille?: number }) {
  const modules = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(valeur);
    qr.make();
    const n = qr.getModuleCount();
    const cases: { x: number; y: number }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) cases.push({ x, y });
    return { n, cases };
  }, [valeur]);
  return (
    <Svg width={taille} height={taille} viewBox={`0 0 ${modules.n} ${modules.n}`} accessibilityLabel="QR code de vérification de l'attestation">
      {modules.cases.map((c) => <Rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width={1.02} height={1.02} fill="#000000" />)}
    </Svg>
  );
}

/** Illustration de carte grise ou de pièce d'identité (écran Pièces). */
export function IllustrationPiece({ identite, recto }: { identite: boolean; recto: boolean }) {
  if (identite) {
    return (
      <Svg width={60} height={40} viewBox="0 0 60 40">
        <Rect x={1} y={1} width={58} height={38} rx={5} fill="#DFF5E6" stroke="#5FA87A" strokeWidth={1.5} />
        {recto ? (
          <>
            <Rect x={6} y={8} width={16} height={18} rx={2} fill="#5FA87A" opacity={0.5} />
            <Rect x={26} y={9} width={28} height={4} rx={2} fill="#5FA87A" />
            <Rect x={26} y={16} width={22} height={4} rx={2} fill="#5FA87A" />
            <Rect x={26} y={23} width={25} height={4} rx={2} fill="#5FA87A" />
          </>
        ) : (
          <>
            <Rect x={6} y={9} width={48} height={4} rx={2} fill="#5FA87A" />
            <Rect x={6} y={16} width={48} height={4} rx={2} fill="#5FA87A" />
            <Rect x={6} y={23} width={40} height={4} rx={2} fill="#5FA87A" />
            <Rect x={6} y={30} width={20} height={4} rx={2} fill="#5FA87A" />
          </>
        )}
      </Svg>
    );
  }
  return (
    <Svg width={60} height={40} viewBox="0 0 60 40">
      <Rect x={1} y={1} width={58} height={38} rx={5} fill="#DDE5FF" stroke="#7A88C9" strokeWidth={1.5} />
      {recto ? (
        <>
          <Rect x={6} y={8} width={48} height={5} rx={2} fill="#7A88C9" />
          <Rect x={6} y={16} width={38} height={4} rx={2} fill="#7A88C9" />
          <Rect x={6} y={23} width={44} height={4} rx={2} fill="#7A88C9" />
          <Rect x={6} y={30} width={30} height={4} rx={2} fill={C.orange} />
        </>
      ) : (
        <>
          <Rect x={6} y={9} width={48} height={4} rx={2} fill="#7A88C9" />
          <Rect x={6} y={16} width={48} height={4} rx={2} fill="#7A88C9" />
          <Rect x={6} y={23} width={40} height={4} rx={2} fill="#7A88C9" />
          <Rect x={6} y={30} width={20} height={4} rx={2} fill="#7A88C9" />
        </>
      )}
    </Svg>
  );
}

/** Étapes de la souscription (maquette V3 « pièces justificatives »). */
export function EtapesSouscription({ active }: { active: 1 | 2 }) {
  const etapes: { libelle: string; icone: NomIcone }[] = [
    { libelle: 'Compte', icone: 'personne' }, { libelle: 'Pièces', icone: 'papiers' }, { libelle: 'Paiement', icone: 'billet' },
  ];
  return (
    <View accessibilityLabel={`Souscription, étape ${active + 1} sur 3`} style={{ flexDirection: 'row', gap: 8 }}>
      {etapes.map((e, i) => (
        <View key={e.libelle} style={[s.etape, { borderBottomColor: i < active ? V3.bleu : i === active ? C.orange : V3.gris }]}>
          <Icone nom={e.icone} taille={22} couleur={i <= active ? V3.bleu : V3.pointille} epaisseur={2} />
          <Texte style={{ fontSize: 12, fontFamily: i === active ? F.tresGras : F.demi, color: i <= active ? C.encre : C.gris }}>{e.libelle}</Texte>
        </View>
      ))}
    </View>
  );
}

/** Coche ronde des tuiles choisies. */
export function CocheRonde({ taille = 22 }: { taille?: number }) {
  return (
    <View style={{ position: 'absolute', top: 8, right: 8, width: taille, height: taille, borderRadius: taille / 2, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={taille * 0.6} height={taille * 0.6} viewBox="0 0 24 24" fill="none"><Path d="M5 12.5 10 17l9-10" stroke={C.blanc} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </View>
  );
}

const s = StyleSheet.create({
  carte: { flex: 1, backgroundColor: C.blanc, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  pied: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.ligne, backgroundColor: C.blanc },
  plaque: { alignSelf: 'flex-start', height: 30, paddingHorizontal: 10, borderRadius: 8, borderWidth: 2, borderColor: C.encre, backgroundColor: C.blanc, justifyContent: 'center' },
  logo: { borderRadius: 10, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center' },
  carreVoiture: { borderRadius: 12, backgroundColor: V3.bleu, alignItems: 'center', justifyContent: 'center' },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 999 },
  date: { fontSize: 12, fontFamily: F.gras, color: C.gris },
  barre: { height: 8, borderRadius: 999, backgroundColor: C.ligne, overflow: 'hidden' },
  pilule: { height: 54, paddingHorizontal: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  etape: { flex: 1, alignItems: 'center', gap: 4, paddingBottom: 8, borderBottomWidth: 3 },
  boutonCarte: { paddingHorizontal: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
