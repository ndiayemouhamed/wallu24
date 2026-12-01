import { StyleSheet, View } from 'react-native';
import { Icone, type NomIcone } from '../ui/Icone';
import { Texte } from '../ui/composants';
import { F } from '../ui/theme';
import { TONS, type Ton } from './outils';

/** Pastille d'état des cartes de Mes objets (assurance, visite technique). */
export function Etat({ ton, icone, libelle }: { ton: Ton; icone: NomIcone; libelle: string }) {
  const t = TONS[ton];
  return (
    <View style={[s.etat, { backgroundColor: t.fond }]}>
      <Icone nom={icone} taille={16} couleur={t.texte} epaisseur={2.2} />
      <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: t.texte }}>{libelle}</Texte>
    </View>
  );
}

/** Encadré coloré de la fiche (« Assuré », « Visite technique »). */
export function Encadre({ ton, icone, titre, detail, children }: { ton: Ton; icone: NomIcone; titre: string; detail: string; children?: React.ReactNode }) {
  const t = TONS[ton];
  return (
    <View style={[s.encadre, { borderColor: t.bord, backgroundColor: t.clair }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[s.carre, { backgroundColor: t.carre }]}><Icone nom={icone} taille={26} couleur="#FFFFFF" epaisseur={2} /></View>
        <View style={{ flex: 1 }}>
          <Texte style={{ fontSize: 16, fontFamily: F.tresGras, color: t.texte }}>{titre}</Texte>
          <Texte style={{ fontSize: 13 }}>{detail}</Texte>
        </View>
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  etat: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  encadre: { gap: 10, padding: 14, borderRadius: 18, borderWidth: 2 },
  carre: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
