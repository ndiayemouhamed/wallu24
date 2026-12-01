import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, type Compagnie } from '../api/client';
import { useApi } from '../api/ContexteApi';
import { useSession } from '../session/ContexteSession';
import { useSimulation } from '../simulation/ContexteSimulation';
import { Icone, Picto, type NomIcone } from '../ui/Icone';
import { Texte } from '../ui/composants';
import { C, F } from '../ui/theme';

const TUILES: { titre: string; texte: string; couleur: string; icone: NomIcone }[] = [
  { titre: 'Mes simulations', texte: 'Retrouvez vos devis', couleur: '#0A7FB0', icone: 'simulations' },
  { titre: 'Sinistres', texte: 'Accident, vol : appelez votre assureur', couleur: '#00796F', icone: 'sinistres' },
  { titre: 'Mes contrats', texte: 'Attestations et échéances', couleur: '#C23A3A', icone: 'contrats' },
  { titre: 'Mes objets', texte: 'Véhicules et biens assurés', couleur: '#8340C9', icone: 'objets' },
];

/** Accueil (V3, d'après H00) : les 4 boutons, la simulation, les assureurs partenaires. */
export default function Accueil() {
  const api = useApi();
  const { recommencer } = useSimulation();
  const { etat } = useSession();
  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const marges = useSafeAreaInsets();
  const [compagnies, setCompagnies] = useState<Compagnie[]>([]);
  useEffect(() => {
    appeler(() => api.GET('/compagnies')).then((r) => { if (r.ok) setCompagnies(r.donnees); });
  }, [api]);
  const bientot = (titre: string) => router.push({ pathname: '/bientot', params: { titre } });

  return (
    <View style={{ flex: 1, backgroundColor: C.bleu }}>
      <View style={[s.entete, { paddingTop: marges.top + 12 }]}>
        <Texte accessibilityRole="header" style={s.marque}>Walloo<Texte style={[s.marque, { color: C.orange }]}>24</Texte></Texte>
        <Pressable testID="compte" accessibilityRole="button"
          onPress={() => (moi ? router.push('/compte') : router.push({ pathname: '/compte/connexion', params: { suite: '/' } }))} style={s.compte}>
          <Texte style={{ color: C.blanc, fontFamily: F.demi, fontSize: 13 }}>{moi ? `${moi.prenom ?? ''} ${(moi.nom ?? '').toUpperCase()}`.trim() || 'Mon compte' : 'Se connecter'}</Texte>
          <Icone nom="personne" taille={26} couleur={C.blanc} epaisseur={1.8} />
        </Pressable>
      </View>
      <ScrollView style={s.carte} contentContainerStyle={[s.contenu, { paddingBottom: marges.bottom + 24 }]}>
        <View style={s.grille}>
          {TUILES.map((t) => (
            <Pressable key={t.titre} accessibilityRole="button" accessibilityLabel={`${t.titre}. ${t.texte}`} onPress={() => {
                const cible = ({ 'Mes contrats': '/contrats', 'Mes simulations': '/simulations', 'Mes objets': '/objets', Sinistres: '/sinistres' } as const)[t.titre as 'Mes contrats'];
                if (!cible) bientot(t.titre);
                else if (moi) router.push(cible);
                else router.push({ pathname: '/compte/connexion', params: { suite: cible } });
              }}
              style={({ pressed }) => [s.tuile, { backgroundColor: t.couleur }, pressed && { opacity: 0.88 }]}>
              <Icone nom={t.icone} taille={34} couleur={C.blanc} />
              <View style={{ gap: 6 }}>
                <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 15 }}>{t.titre}</Texte>
                <Texte style={{ color: C.blanc, fontSize: 12, lineHeight: 16 }}>{t.texte}</Texte>
              </View>
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Faire une simulation. Comparez les prix des assureurs" testID="simuler"
          onPress={() => { recommencer(); router.push('/simulation/branche'); }} style={({ pressed }) => [s.simuler, pressed && { backgroundColor: C.doux }]}>
          <View style={s.carrePicto}><Picto nom="auto" /></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Texte style={{ fontFamily: F.tresGras, fontSize: 15 }}>Faire une simulation</Texte>
            <Texte style={{ fontSize: 12, color: C.gris }}>Comparez les prix des assureurs</Texte>
          </View>
          <View style={s.rond}><Icone nom="fleche" taille={18} couleur={C.bleu} epaisseur={2.4} /></View>
        </Pressable>
        {compagnies.length > 0 && (
          <>
            <Texte style={{ fontFamily: F.gras, fontSize: 13, color: C.gris }}>Nos partenaires</Texte>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {compagnies.map((c) => (
                <View key={c.code} accessible accessibilityRole="image" accessibilityLabel={`Logo ${c.nom}`} style={s.partenaire}>
                  <Texte style={{ fontFamily: F.tresGras, fontSize: 10, color: C.bleu }}>{c.code}</Texte>
                </View>
              ))}
            </ScrollView>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  entete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 22 },
  marque: { color: C.blanc, fontFamily: F.tresGras, fontSize: 24 },
  compte: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  carte: { flex: 1, backgroundColor: C.blanc, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  contenu: { padding: 16, paddingTop: 20, gap: 16 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tuile: { flexBasis: '47%', flexGrow: 1, minHeight: 150, borderRadius: 18, padding: 16, justifyContent: 'space-between' },
  simuler: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.ligne },
  carrePicto: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  partenaire: { width: 66, height: 66, borderRadius: 16, backgroundColor: '#F4F6FF', borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center' },
});
