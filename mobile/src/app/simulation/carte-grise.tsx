import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';
import { useApiComplete } from '../../api/ContexteApi';
import { accueil } from '../../session/navigation';
import { lireCarteGrise, reponsesLues, type EchecLecture, type Photo } from '../../simulation/carteGrise';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { estMoto } from '../../simulation/regles';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, EcranCarte, V3 } from '../../ui/v3';

type Etape = { nom: 'recto' } | { nom: 'verso'; recto: Photo } | { nom: 'lecture' } | { nom: 'echec'; cause: EchecLecture };

const ORANGE = C.orange;

/** Carte grise dessinée, zones lues en orange (maquettes Mobile-V6-CarteGrise-Photo et -Verso). */
function DessinCarte({ verso }: { verso: boolean }) {
  return (
    <View style={s.cadre} accessible accessibilityRole="image"
      accessibilityLabel={verso ? 'Dos de la carte grise : marque, énergie, puissance, places' : 'Devant de la carte grise : immatriculation et titulaire'}>
      <Svg width="100%" height="100%" viewBox="0 0 300 196" preserveAspectRatio="xMidYMid meet">
        <Path d="M4 34V12a8 8 0 0 1 8-8h22M266 4h22a8 8 0 0 1 8 8v22M296 162v22a8 8 0 0 1-8 8h-22M34 192H12a8 8 0 0 1-8-8v-22"
          fill="none" stroke={ORANGE} strokeWidth={5} strokeLinecap="round" />
        {verso ? (
          <>
            <Rect x={22} y={22} width={256} height={152} rx={12} fill="#ECEDEF" stroke="#9A9DA6" strokeWidth={2} />
            {[40, 60].map((y) => <Rect key={y} x={38} y={y} width={60} height={8} rx={4} fill="#9A9DA6" />)}
            <Rect x={110} y={40} width={70} height={8} rx={4} fill="#9A9DA6" /><Rect x={196} y={40} width={64} height={8} rx={4} fill={ORANGE} />
            <Rect x={110} y={60} width={80} height={8} rx={4} fill="#9A9DA6" /><Rect x={196} y={60} width={50} height={8} rx={4} fill="#9A9DA6" />
            <Rect x={38} y={80} width={60} height={8} rx={4} fill="#9A9DA6" /><Rect x={110} y={78} width={60} height={12} rx={4} fill={ORANGE} /><Rect x={196} y={78} width={50} height={12} rx={4} fill={ORANGE} />
            <Rect x={38} y={100} width={60} height={8} rx={4} fill="#9A9DA6" /><Rect x={110} y={98} width={56} height={12} rx={4} fill={ORANGE} /><Rect x={196} y={98} width={30} height={12} rx={4} fill={ORANGE} />
            <Rect x={38} y={122} width={60} height={8} rx={4} fill="#9A9DA6" /><Rect x={110} y={120} width={120} height={12} rx={4} fill={ORANGE} />
            <Rect x={38} y={152} width={224} height={10} rx={3} fill="#6B6E75" />
          </>
        ) : (
          <>
            <Rect x={22} y={22} width={256} height={152} rx={12} fill="#DDE5FF" stroke="#7A88C9" strokeWidth={2} />
            <SvgText x={38} y={52} fontSize={18} fontFamily={F.tresGras} fontWeight="800" fill={V3.bleu}>SN</SvgText>
            <Rect x={84} y={38} width={130} height={10} rx={4} fill="#7A88C9" />
            <Rect x={38} y={70} width={110} height={14} rx={4} fill={ORANGE} />
            <Rect x={174} y={70} width={88} height={8} rx={4} fill="#7A88C9" />
            <Rect x={38} y={94} width={90} height={8} rx={4} fill="#7A88C9" />
            <Rect x={174} y={92} width={88} height={14} rx={4} fill={ORANGE} />
            <Rect x={38} y={110} width={120} height={8} rx={4} fill="#7A88C9" />
            <Rect x={38} y={126} width={70} height={8} rx={4} fill="#7A88C9" />
            <Rect x={38} y={148} width={140} height={8} rx={4} fill="#7A88C9" />
          </>
        )}
      </Svg>
    </View>
  );
}

function Conseil({ children, fait }: { children: string; fait?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icone nom="coche" taille={22} couleur={C.vert} epaisseur={fait ? 3 : 2.4} />
      <Texte style={{ flex: 1, fontSize: 14, lineHeight: 19, fontFamily: fait ? F.gras : F.normal }}>{children}</Texte>
    </View>
  );
}

/** Photo : appareil photo (ou galerie) sur téléphone, choix d'un fichier sur le web ; null si annulée. */
async function prendrePhoto(camera: boolean): Promise<Photo | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false };
  let choix: ImagePicker.ImagePickerResult;
  if (camera) {
    const droit = await ImagePicker.requestCameraPermissionsAsync();
    choix = droit.granted ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  } else {
    choix = await ImagePicker.launchImageLibraryAsync(options);
  }
  const a = choix.canceled ? null : choix.assets?.[0];
  return a ? { uri: a.uri, file: a.file ?? undefined, typeMime: a.mimeType ?? undefined } : null;
}

const ECHECS: Record<EchecLecture, { titre: string; texte: string }> = {
  illisible: { titre: 'Carte difficile à lire', texte: "Reprenez les photos bien à plat et à la lumière, ou remplissez vous-même : c'est rapide." },
  indisponible: { titre: 'Lecture impossible pour le moment', texte: "Remplissez vous-même les informations de la carte grise : c'est rapide." },
  reseau: { titre: 'Pas de connexion', texte: 'La carte grise n\'a pas pu être lue. Remplissez vous-même, ou reprenez les photos une fois connecté.' },
};

/**
 * Étape 1 : la carte grise, en premier comme chez Wave (décision du 05/12/2026). Photo du devant puis
 * du dos, lecture par le serveur, puis « Votre véhicule » prérempli à vérifier. « Saisir à la main »
 * mène au même écran, vide ; un échec de lecture aussi.
 */
export default function CarteGrise() {
  const api = useApiComplete();
  const { reponses, modifier, garderCarteGrise } = useSimulation();
  const [etape, setEtape] = useState<Etape>({ nom: 'recto' });
  const moto = estMoto(reponses);

  const aLaMain = () => router.replace('/simulation/vehicule');

  const lire = async (recto: Photo, verso: Photo) => {
    setEtape({ nom: 'lecture' });
    const r = await lireCarteGrise(api, recto, verso);
    if (r.ok) {
      garderCarteGrise({ recto, verso, lue: r.lue });
      modifier(reponsesLues(r.lue, reponses));
      router.replace('/simulation/vehicule');
    } else {
      // Photos lisibles mais non lues (réseau, service) : gardées pour les pièces du devis.
      garderCarteGrise(r.echec === 'illisible' ? null : { recto, verso, lue: null });
      setEtape({ nom: 'echec', cause: r.echec });
    }
  };

  const photographier = async (camera: boolean) => {
    const photo = await prendrePhoto(camera);
    if (!photo) return;
    if (etape.nom === 'recto') setEtape({ nom: 'verso', recto: photo });
    else if (etape.nom === 'verso') await lire(etape.recto, photo);
  };
  // Sur téléphone : appareil photo ou galerie ; sur le web : choix d'un fichier.
  const ajouter = () => {
    if (Platform.OS === 'web') { void photographier(false); return; }
    Alert.alert('Photo de la carte grise', undefined, [
      { text: 'Prendre une photo', onPress: () => void photographier(true) },
      { text: 'Choisir dans la galerie', onPress: () => void photographier(false) },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };
  const retour = () => {
    if (etape.nom === 'verso' || etape.nom === 'echec') setEtape({ nom: 'recto' });
    else router.back();
  };

  if (etape.nom === 'lecture') {
    return (
      <EcranCarte titre="Votre carte grise" surRetour={() => undefined} surFermer={accueil} gap={20}>
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 12 }}>
          <ActivityIndicator size="large" color={V3.bleu} accessibilityLabel="Lecture en cours" />
          <Texte accessibilityRole="header" style={{ fontSize: 22, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>Lecture de votre carte grise…</Texte>
          <Texte style={{ fontSize: 14, color: C.gris, textAlign: 'center' }}>Quelques secondes.</Texte>
        </View>
        <View style={s.liste}>
          <Conseil>Immatriculation et titulaire</Conseil>
          <Conseil>{moto ? 'Marque et cylindrée' : 'Marque, énergie et puissance'}</Conseil>
          <Conseil>Places et année</Conseil>
        </View>
      </EcranCarte>
    );
  }

  if (etape.nom === 'echec') {
    const e = ECHECS[etape.cause];
    const pied = (
      <View style={{ flex: 1, gap: 10 }}>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="remplir-main" libelle="REMPLIR À LA MAIN" surAppui={aLaMain} /></View>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="reprendre" libelle="REPRENDRE LES PHOTOS" ton="gris" surAppui={() => setEtape({ nom: 'recto' })} /></View>
      </View>
    );
    return (
      <EcranCarte titre="Votre carte grise" surRetour={retour} surFermer={accueil} pied={pied} gap={18}>
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 20 }}>
          <View style={s.rondJaune}><Icone nom="appareil" taille={46} couleur={V3.brun} epaisseur={1.9} /></View>
          <Texte accessibilityRole="header" style={{ fontSize: 22, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>{e.titre}</Texte>
          <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris, textAlign: 'center' }}>{e.texte}</Texte>
        </View>
      </EcranCarte>
    );
  }

  const verso = etape.nom === 'verso';
  const pied = (
    <View style={{ flex: 1, gap: 4, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID={verso ? 'photo-verso' : 'photo-recto'} libelle={verso ? 'PHOTO DU DOS' : 'PHOTO DU DEVANT'} icone="appareil" surAppui={ajouter} />
      </View>
      <Pressable testID="saisir-main" accessibilityRole="link" onPress={aLaMain} style={s.lien} hitSlop={6}>
        <Texte style={{ fontSize: 14, fontFamily: F.gras, color: V3.bleu, textAlign: 'center', textDecorationLine: 'underline' }}>Pas la carte sous la main ? Saisir à la main</Texte>
      </Pressable>
    </View>
  );
  return (
    <EcranCarte titre="Votre carte grise" surRetour={retour} surFermer={accueil} pied={pied} gap={16}>
      <View style={s.faces} accessibilityLabel={verso ? 'Étape : dos de la carte' : 'Étape : devant de la carte'}>
        <View style={[s.face, s.faceFaite]}><Texte style={s.faceTexte}>1. Devant</Texte></View>
        <View style={[s.face, verso ? s.faceFaite : s.faceAVenir]}><Texte style={[s.faceTexte, !verso && { color: C.gris }]}>2. Dos</Texte></View>
      </View>
      <View style={{ gap: 6 }}>
        <Texte accessibilityRole="header" style={{ fontSize: 22, lineHeight: 28, fontFamily: F.tresGras, color: V3.bleu }}>
          {verso ? 'Retournez la carte grise' : 'Photo du devant de la carte grise'}
        </Texte>
        <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris }}>
          {verso ? (moto ? 'Le dos donne la marque et la cylindrée.' : "Le dos donne la puissance, l'énergie et les places.") : 'On lit la carte pour vous, puis on vous montre les prix.'}
        </Texte>
      </View>
      <DessinCarte verso={verso} />
      <View style={s.liste}>
        {verso && <Conseil fait>Devant : photo prise</Conseil>}
        <Conseil>Carte entière dans le cadre</Conseil>
        <Conseil>Bien éclairée, sans reflet</Conseil>
        {!verso && <Conseil>D'abord le devant, puis le dos</Conseil>}
      </View>
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  cadre: { width: '100%', aspectRatio: 1.45, maxHeight: 240, borderRadius: 20, backgroundColor: '#10153F', padding: 12, alignSelf: 'center' },
  liste: { gap: 10 },
  faces: { flexDirection: 'row', gap: 8 },
  face: { flex: 1, minWidth: 0, alignItems: 'center', paddingBottom: 8, borderBottomWidth: 3 },
  faceFaite: { borderBottomColor: C.orange },
  faceAVenir: { borderBottomColor: V3.gris },
  faceTexte: { fontSize: 13, fontFamily: F.tresGras, color: C.encre },
  lien: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  rondJaune: { width: 96, height: 96, borderRadius: 48, backgroundColor: V3.jaune, alignItems: 'center', justifyContent: 'center' },
});
