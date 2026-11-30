import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { bornerCv, CV_MAX, CV_MIN, ENERGIES, formaterSaisie, nombreErreurs, verifierVehicule, type ErreursVehicule } from '../../simulation/regles';
import { Icone, TRACES } from '../../ui/Icone';
import { BarreEtapes, BoutonPrincipal, MessageErreur, Pied, Texte, TitreSection, Tuile } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { CATEGORIES } from '../../simulation/categories';

function Pompe({ goutte }: { goutte: string | null }) {
  if (!goutte) return <Icone nom="eclair" taille={44} couleur="#0B7A9B" epaisseur={1.6} />;
  return (
    <View style={{ width: 44, height: 44 }}>
      <Svg width={44} height={44} viewBox="0 0 24 24" fill="none"><Path d={TRACES.pompe} stroke={C.bleu} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      <View style={[s.goutte, { backgroundColor: goutte }]} />
    </View>
  );
}

/** Étape 1 sur 3 : la voiture (V3 illustrée). */
export default function Vehicule() {
  const { reponses: r, modifier } = useSimulation();
  const [erreurs, setErreurs] = useState<ErreursVehicule>({});
  const defilement = useRef<ScrollViewInstance>(null);
  const categorie = CATEGORIES.find((c) => c.numero === r.categorie) ?? CATEGORIES[0];
  const n = nombreErreurs(erreurs);

  const changer = (c: Parameters<typeof modifier>[0]) => {
    modifier(c);
    if ('energie' in c) setErreurs((e) => ({ ...e, energie: undefined }));
    if ('valeur' in c) setErreurs((e) => ({ ...e, valeur: undefined }));
  };
  const voirLesPrix = () => {
    const e = verifierVehicule(r);
    setErreurs(e);
    if (nombreErreurs(e)) { defilement.current?.scrollTo({ y: 0, animated: true }); return; }
    router.push('/simulation/formules');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={1} libelle="Étape 1 sur 3 : votre véhicule" surRetour={() => router.back()} />
      <ScrollView ref={defilement} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        {n > 0 && (
          <View accessibilityRole="alert" style={s.bandeau}>
            <View style={s.bandeauIcone}><Icone nom="exclamation" taille={24} couleur={C.blanc} epaisseur={3} /></View>
            <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: C.rouge }}>{n === 1 ? '1 réponse à corriger' : `${n} réponses à corriger`}</Texte>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={s.grandPicto}><Icone nom="auto" taille={38} couleur={C.blanc} epaisseur={1.7} /></View>
          <View style={{ gap: 2, flex: 1 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Votre voiture</Texte>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Texte style={{ fontSize: 14, color: C.gris }}>{categorie.titre.split(' /')[0]} · </Texte>
              <Pressable accessibilityRole="link" accessibilityLabel="Changer de catégorie" onPress={() => router.back()} hitSlop={10}>
                <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>changer</Texte>
              </Pressable>
            </View>
          </View>
        </View>

        <TitreSection icone="pompe">Carburant</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Carburant" style={[s.rangee, erreurs.energie && s.groupeErreur]}>
          {ENERGIES.map((e) => (
            <Tuile key={e.code} testID={`energie-${e.code}`} libelle={e.libelle} choisie={r.energie === e.code} erreur={!!erreurs.energie} surAppui={() => changer({ energie: e.code })}>
              <Pompe goutte={e.goutte} />
            </Tuile>
          ))}
        </View>
        {erreurs.energie && <MessageErreur>{erreurs.energie}</MessageErreur>}
        <View style={s.aide}>
          <Texte style={{ fontSize: 13, lineHeight: 19 }}>
            <Texte style={{ fontSize: 13, fontFamily: F.gras }}>Voiture hybride ? </Texte>Choisissez <Texte style={{ fontSize: 13, fontFamily: F.gras }}>Essence</Texte> ou <Texte style={{ fontSize: 13, fontFamily: F.gras }}>Gazole</Texte>, selon son moteur.
          </Texte>
        </View>

        <TitreSection icone="eclair">Puissance (CV)</TitreSection>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable testID="cv-moins" accessibilityRole="button" accessibilityLabel="Moins" disabled={r.cv <= CV_MIN} onPress={() => changer({ cv: bornerCv(r.cv - 1) })} style={[s.pas, r.cv <= CV_MIN && { opacity: 0.4 }]}>
            <Texte style={s.pasTexte}>−</Texte>
          </Pressable>
          <Texte testID="cv" accessibilityLiveRegion="polite" accessibilityLabel={`${r.cv} chevaux`} style={s.cv}>{r.cv}</Texte>
          <Pressable testID="cv-plus" accessibilityRole="button" accessibilityLabel="Plus" disabled={r.cv >= CV_MAX} onPress={() => changer({ cv: bornerCv(r.cv + 1) })} style={[s.pas, r.cv >= CV_MAX && { opacity: 0.4 }]}>
            <Texte style={s.pasTexte}>+</Texte>
          </Pressable>
        </View>
        <View style={s.carteGrise} accessible accessibilityLabel="Sur la carte grise, ligne Puissance fiscale, le nombre avant CV.">
          <View style={s.carteGriseDessin}>
            <View style={[s.trait, { width: '70%' }]} /><View style={[s.trait, { width: '90%' }]} />
            <View style={{ height: 9, borderRadius: 3, backgroundColor: C.orange }} /><View style={[s.trait, { width: '60%' }]} />
          </View>
          <Texte style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>
            Sur la carte grise : ligne <Texte style={{ fontSize: 13, fontFamily: F.gras }}>« Puissance fiscale »</Texte>, le nombre avant <Texte style={{ fontSize: 13, fontFamily: F.gras }}>CV</Texte>.
          </Texte>
        </View>

        <TitreSection icone="billet">Valeur de la voiture</TitreSection>
        <View style={[s.champ, erreurs.valeur && s.champErreur]}>
          <TextInput testID="valeur" accessibilityLabel="Valeur de la voiture en francs CFA" inputMode="numeric" keyboardType="number-pad" placeholder="0" placeholderTextColor="#9A9DA6"
            value={r.valeur} onChangeText={(t) => changer({ valeur: formaterSaisie(t) })} style={s.champTexte} maxLength={14} returnKeyType="done" />
          <Texte style={{ fontSize: 15, fontFamily: F.gras, color: C.gris }}>F CFA</Texte>
        </View>
        {erreurs.valeur && <MessageErreur>{erreurs.valeur}</MessageErreur>}

        <TitreSection icone="remorque">Remorque</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Remorque" style={s.rangee}>
          <Tuile testID="remorque-oui" libelle="Avec remorque" choisie={r.remorque} surAppui={() => changer({ remorque: true })}><Icone nom="remorque" taille={44} couleur={C.bleu} epaisseur={1.6} /></Tuile>
          <Tuile testID="remorque-non" libelle="Sans remorque" choisie={!r.remorque} surAppui={() => changer({ remorque: false })}><Icone nom="sansRemorque" taille={44} couleur={C.bleu} epaisseur={1.6} /></Tuile>
        </View>
      </ScrollView>
      <Pied><BoutonPrincipal testID="voir-prix" libelle="Voir les prix" icone="billet" surAppui={voirLesPrix} /></Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 18 },
  bandeau: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.rougeFond },
  bandeauIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.rouge, alignItems: 'center', justifyContent: 'center' },
  grandPicto: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  rangee: { flexDirection: 'row', gap: 10 },
  groupeErreur: { padding: 8, borderRadius: 18, borderWidth: 2, borderColor: C.rouge },
  goutte: { position: 'absolute', right: -2, bottom: 2, width: 16, height: 16, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomRightRadius: 8, transform: [{ rotate: '-45deg' }], borderWidth: 2, borderColor: C.blanc },
  aide: { padding: 12, borderRadius: 14, backgroundColor: C.doux },
  pas: { width: 60, height: 60, borderRadius: 18, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  pasTexte: { fontSize: 30, fontFamily: F.tresGras, color: C.bleu },
  cv: { flex: 1, textAlign: 'center', fontSize: 34, fontFamily: F.tresGras, color: C.bleu },
  carteGrise: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.lavande },
  carteGriseDessin: { width: 96, height: 62, borderRadius: 8, backgroundColor: C.blanc, borderWidth: 1, borderColor: '#C9CCD8', padding: 6, gap: 4 },
  trait: { height: 5, borderRadius: 3, backgroundColor: '#D5D7DE' },
  champ: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  champTexte: { flex: 1, fontSize: 22, fontFamily: F.tresGras, color: C.encre, paddingVertical: 12 },
});
