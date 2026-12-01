import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { accueil } from '../../session/navigation';
import { Icone, type NomIcone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { CarreIcone, nomCourt, Note, V3 } from '../../ui/v3';

const CONSEILS: { icone: NomIcone; texte: string }[] = [
  { icone: 'document', texte: "Gardez l'original du constat." },
  { icone: 'auto', texte: "Attendez l'accord de l'assureur avant de faire réparer." },
  { icone: 'papiers', texte: 'Retrouvez votre déclaration dans Sinistres.' },
];

/** Déclaration envoyée (maquette V3 « Sinistres › déclaration envoyée »). */
export default function SinistreEnvoye() {
  const { numero, compagnie, nom, echecs } = useLocalSearchParams<{ numero: string; compagnie: string; nom: string; echecs?: string }>();
  const api = useApi();
  const marges = useSafeAreaInsets();
  const [telephone, setTelephone] = useState<string | null>(null);
  useEffect(() => {
    appeler(() => api.GET('/compagnies')).then((r) => { if (r.ok) setTelephone(r.donnees.find((c) => c.code === compagnie)?.telephone ?? null); });
  }, [api, compagnie]);
  const court = nomCourt(nom ?? compagnie ?? '');
  const manquantes = Number(echecs ?? 0);

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <ScrollView contentContainerStyle={[s.contenu, { paddingTop: marges.top + 48 }]}>
        <View style={s.halo}><View style={s.rond}><Icone nom="coche" taille={48} couleur={C.blanc} epaisseur={2.8} /></View></View>
        <Texte accessibilityRole="header" style={s.titre}>Déclaration envoyée</Texte>
        <Texte style={{ fontSize: 15, color: C.gris, textAlign: 'center' }}>{`${court} a reçu votre déclaration et va vous appeler.`}</Texte>
        <View style={s.numero}>
          <Texte style={{ fontSize: 11, fontFamily: F.gras, color: C.gris }}>Numéro du sinistre</Texte>
          <Texte testID="numero-sinistre" style={{ fontSize: 17, fontFamily: F.tresGras, color: V3.bleu, letterSpacing: 0.5 }}>{numero}</Texte>
        </View>
        {manquantes > 0 && (
          <Note icone="attention" fond={V3.jaune} couleur={V3.jauneTexte}>
            {manquantes === 1 ? "1 photo n'a pas pu être envoyée : montrez-la à votre assureur quand il vous appellera."
              : `${manquantes} photos n'ont pas pu être envoyées : montrez-les à votre assureur quand il vous appellera.`}
          </Note>
        )}
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
          {CONSEILS.map((c) => (
            <View key={c.texte} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <CarreIcone icone={c.icone} />
              <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.demi }}>{c.texte}</Texte>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[s.pied, { paddingBottom: Math.max(marges.bottom, 16) + 10 }]}>
        {telephone && (
          <Pressable accessibilityRole="button" onPress={() => Linking.openURL(`tel:${telephone}`)} style={({ pressed }) => [s.bouton, { backgroundColor: C.orange }, pressed && { opacity: 0.85 }]}>
            <Icone nom="combine" taille={20} couleur={C.blanc} epaisseur={2.4} />
            <Texte style={[s.libelle, { color: C.blanc }]}>{`APPELER ${court.toUpperCase()}`}</Texte>
          </Pressable>
        )}
        <Pressable testID="accueil" accessibilityRole="button" onPress={accueil} style={({ pressed }) => [s.bouton, { backgroundColor: V3.gris }, pressed && { opacity: 0.85 }]}>
          <Icone nom="maison" taille={18} couleur={V3.grisTexte} epaisseur={2.2} />
          <Texte style={[s.libelle, { color: V3.grisTexte }]}>RETOUR À L'ACCUEIL</Texte>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { alignItems: 'center', gap: 14, paddingHorizontal: 22, paddingBottom: 16 },
  halo: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#E5F2DE', alignItems: 'center', justifyContent: 'center' },
  rond: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.vert, alignItems: 'center', justifyContent: 'center' },
  titre: { marginTop: 8, fontSize: 24, fontFamily: F.tresGras, color: V3.bleu },
  numero: { alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, backgroundColor: V3.lavande },
  pied: { gap: 10, paddingHorizontal: 22, paddingTop: 10 },
  bouton: { height: 54, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  libelle: { fontSize: 14, fontFamily: F.tresGras },
});
