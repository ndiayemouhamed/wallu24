import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';
import { useApiComplete } from '../../api/ContexteApi';
import { accueil } from '../../session/navigation';
import { lireCarteGrise, reponsesLues, type EchecLecture, type Photo } from '../../simulation/carteGrise';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, EcranCarte, V3 } from '../../ui/v3';

type Etape = { nom: 'recto' } | { nom: 'verso'; recto: Photo } | { nom: 'lecture'; recto: Photo; verso: Photo } | { nom: 'echec'; cause: EchecLecture };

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

/** Conseil en image : grande icône, deux mots dessous. */
function Conseil({ icone, mots }: { icone: 'viser' | 'soleil'; mots: string }) {
  return (
    <View style={s.conseil} accessible accessibilityLabel={mots}>
      <View style={s.rondConseil}><Icone nom={icone} taille={30} couleur={C.vert} epaisseur={2.2} /></View>
      <Texte style={{ fontSize: 14, lineHeight: 18, fontFamily: F.gras, textAlign: 'center' }}>{mots}</Texte>
    </View>
  );
}

type EtatFace = 'prise' | 'maintenant' | 'ensuite';

/** Pastille d'une face : numéro (ou la photo prise, cochée), nom, et « refaire ». */
function Face({ numero, nom, photo, etat, surRefaire, testID }: {
  numero: number; nom: string; photo?: Photo; etat: EtatFace; surRefaire?: () => void; testID: string;
}) {
  const libelle = etat === 'prise' ? 'Photo prise' : etat === 'maintenant' ? 'À prendre' : 'Ensuite';
  const couleur = etat === 'prise' ? C.vert : etat === 'maintenant' ? C.orange : '#9A9DA6';
  const contenu = (
    <>
      <View style={[s.rond, { backgroundColor: couleur }]}>
        {photo ? <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          : <Texte style={{ fontSize: 18, fontFamily: F.tresGras, color: C.blanc }}>{numero}</Texte>}
        {etat === 'prise' && <View style={s.coche}><Icone nom="coche" taille={14} couleur={C.blanc} epaisseur={3.4} /></View>}
      </View>
      <Texte numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontFamily: F.tresGras, color: etat === 'ensuite' ? C.gris : C.encre }}>{nom}</Texte>
      {surRefaire && <View style={{ marginLeft: 'auto' }}><Icone nom="recharger" taille={18} couleur={V3.bleu} epaisseur={2.4} /></View>}
    </>
  );
  const style = [s.face, etat === 'prise' && s.facePrise, etat === 'maintenant' && s.faceMaintenant];
  // Photo prise : toute la pastille sert à la refaire (grande cible, icône « refaire »).
  if (surRefaire) {
    return (
      <View testID={testID} accessibilityLabel={`${numero}. ${nom} : ${libelle}`} style={{ flexGrow: 1, flexBasis: 120, minWidth: 0 }}>
        <Pressable testID={`${testID}-refaire`} accessibilityRole="button" accessibilityLabel={`${numero}. ${nom} : ${libelle}. Refaire la photo`} onPress={surRefaire}
          style={({ pressed }) => [...style, { flexBasis: 'auto' }, pressed && { opacity: 0.8 }]}>{contenu}</Pressable>
      </View>
    );
  }
  return <View testID={testID} accessible accessibilityLabel={`${numero}. ${nom} : ${libelle}`} style={style}>{contenu}</View>;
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
  illisible: { titre: 'Photo pas claire', texte: 'Reprenez la photo, ou remplissez à la main.' },
  lourde: { titre: 'Photo trop lourde', texte: 'Reprenez la photo avec l\'appareil photo, ou remplissez à la main.' },
  indisponible: { titre: 'Lecture impossible', texte: 'Remplissez à la main.' },
  reseau: { titre: 'Pas de connexion', texte: 'Remplissez à la main, ou reprenez les photos plus tard.' },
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

  const aLaMain = () => router.replace('/simulation/vehicule');

  const lire = async (recto: Photo, verso: Photo) => {
    setEtape({ nom: 'lecture', recto, verso });
    const r = await lireCarteGrise(api, recto, verso);
    if (r.ok) {
      garderCarteGrise({ recto, verso, lue: r.lue });
      modifier(reponsesLues(r.lue, reponses));
      router.replace('/simulation/vehicule');
    } else {
      // Photos lisibles mais non lues (réseau, service) : gardées pour les pièces du devis.
      garderCarteGrise(r.echec === 'illisible' || r.echec === 'lourde' ? null : { recto, verso, lue: null });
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
      <EcranCarte titre="Votre carte grise" surRetour={() => undefined} surFermer={accueil} gap={24}>
        <View style={s.faces}>
          <Face numero={1} nom="Devant" photo={etape.recto} etat="prise" testID="face-recto" />
          <Face numero={2} nom="Dos" photo={etape.verso} etat="prise" testID="face-verso" />
        </View>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 20 }} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={V3.bleu} accessibilityLabel="Lecture en cours" />
          <Texte accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>Lecture…</Texte>
        </View>
      </EcranCarte>
    );
  }

  if (etape.nom === 'echec') {
    const e = ECHECS[etape.cause];
    const pied = (
      <View style={{ flex: 1, gap: 10 }}>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="remplir-main" libelle="REMPLIR À LA MAIN" icone="crayon" surAppui={aLaMain} /></View>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="reprendre" libelle="REPRENDRE LES PHOTOS" icone="appareil" ton="gris" surAppui={() => setEtape({ nom: 'recto' })} /></View>
      </View>
    );
    return (
      <EcranCarte titre="Votre carte grise" surRetour={retour} surFermer={accueil} pied={pied} gap={18}>
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 20 }}>
          <View style={s.rondJaune}><Icone nom={etape.cause === 'reseau' ? 'alerte' : 'appareil'} taille={46} couleur={V3.brun} epaisseur={1.9} /></View>
          <Texte accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>{e.titre}</Texte>
          <Texte style={{ fontSize: 16, lineHeight: 23, color: C.gris, textAlign: 'center' }}>{e.texte}</Texte>
        </View>
      </EcranCarte>
    );
  }

  // Deux écrans distincts : le devant, puis le dos. Peu de texte, des images ; « à la main » à chaque écran.
  const verso = etape.nom === 'verso';
  const pied = (
    <View style={{ flex: 1, gap: 10 }}>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID={verso ? 'photo-verso' : 'photo-recto'} libelle={verso ? 'PHOTO DU DOS' : 'PHOTO DU DEVANT'} icone="appareil" surAppui={ajouter} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID="saisir-main" libelle="REMPLIR À LA MAIN" icone="crayon" ton="gris" surAppui={aLaMain} />
      </View>
    </View>
  );
  return (
    <EcranCarte titre={verso ? 'Carte grise · 2 sur 2' : 'Carte grise · 1 sur 2'} surRetour={retour} surFermer={accueil} pied={pied} gap={18}>
      <View style={s.faces}>
        <Face numero={1} nom="Devant" testID="face-recto" photo={verso ? etape.recto : undefined} etat={verso ? 'prise' : 'maintenant'}
          surRefaire={verso ? () => setEtape({ nom: 'recto' }) : undefined} />
        <Face numero={2} nom="Dos" testID="face-verso" etat={verso ? 'maintenant' : 'ensuite'} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {verso && <Icone nom="recharger" taille={28} couleur={C.orange} epaisseur={2.4} />}
        <Texte accessibilityRole="header" style={{ flex: 1, minWidth: 0, fontSize: 26, lineHeight: 32, fontFamily: F.tresGras, color: V3.bleu }}>
          {verso ? 'Retournez : le dos' : 'Le devant'}
        </Texte>
      </View>
      <DessinCarte verso={verso} />
      <View style={s.conseils}>
        <Conseil icone="viser" mots="Toute la carte" />
        <Conseil icone="soleil" mots="Bonne lumière" />
      </View>
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  cadre: { width: '100%', aspectRatio: 1.45, maxHeight: 230, borderRadius: 20, backgroundColor: '#10153F', padding: 12, alignSelf: 'center' },
  conseils: { flexDirection: 'row', gap: 10 },
  conseil: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  rondConseil: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#F6FFF2', borderWidth: 1, borderColor: '#BFE3AE', alignItems: 'center', justifyContent: 'center' },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  face: { flexGrow: 1, flexBasis: 120, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 7, borderRadius: 16, borderWidth: 2, borderColor: V3.gris, backgroundColor: C.blanc },
  facePrise: { borderColor: C.vert, backgroundColor: '#F6FFF2' },
  faceMaintenant: { borderWidth: 3, borderColor: C.orange },
  rond: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  coche: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(31,107,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  rondJaune: { width: 96, height: 96, borderRadius: 48, backgroundColor: V3.jaune, alignItems: 'center', justifyContent: 'center' },
});
