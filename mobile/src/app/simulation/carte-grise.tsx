import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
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
// Couleurs de la vraie carte grise sénégalaise (fond vert pâle, « SN » rouge, textes gris-vert).
const FOND = '#DCEBDF';
const BORD = '#9DBBA6';
const SCEAU = '#B5CFBD';
const ETIQUETTE = '#56665C';
const VALEUR = '#1F2A24';

/** Étiquette (petit texte) et valeur de la carte, avec un surlignage orange pour ce qui est lu. */
function Champ({ x, y, etiquette, valeur, lu, largeur = 70 }: { x: number; y: number; etiquette: string; valeur: string; lu?: boolean; largeur?: number }) {
  return (
    <>
      <SvgText x={x} y={y} fontSize={6.5} fontFamily={F.gras} fill={ETIQUETTE}>{etiquette}</SvgText>
      {lu && <Rect x={x - 3} y={y + 3} width={largeur} height={14} rx={3} fill={ORANGE} fillOpacity={0.28} stroke={ORANGE} strokeWidth={1.5} />}
      <SvgText x={x} y={y + 13.5} fontSize={9.5} fontFamily={F.tresGras} fontWeight="700" fill={VALEUR}>{valeur}</SvgText>
    </>
  );
}

/** Fond commun : carte vert pâle et sceau (guilloche) au centre, comme l'original. */
function FondCarte() {
  return (
    <>
      <Rect x={18} y={18} width={264} height={160} rx={10} fill={FOND} stroke={BORD} strokeWidth={1.5} />
      <Circle cx={190} cy={112} r={40} fill="none" stroke={SCEAU} strokeWidth={2} strokeDasharray="3 2" />
      <Circle cx={190} cy={112} r={30} fill="none" stroke={SCEAU} strokeWidth={1.5} />
      <Circle cx={190} cy={112} r={19} fill="none" stroke={SCEAU} strokeWidth={1.2} strokeDasharray="1.5 2" />
    </>
  );
}

/** Drapeau du Sénégal (vert, jaune étoilé, rouge). */
function Drapeau({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Rect x={x} y={y} width={8} height={16} fill="#00853F" />
      <Rect x={x + 8} y={y} width={8} height={16} fill="#FDEF42" />
      <Rect x={x + 16} y={y} width={8} height={16} fill="#E31B23" />
      <Path d={`M${x + 12} ${y + 5}l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.9 2.8-.3z`} fill="#00853F" />
    </G>
  );
}

/**
 * Carte grise dessinée d'après la vraie (vert pâle, « SN » rouge, drapeau, sceau), données fictives ;
 * zones lues surlignées en orange (maquettes Mobile-V6-CarteGrise-Photo et -Verso).
 */
function DessinCarte({ verso }: { verso: boolean }) {
  return (
    <View style={s.cadre} accessible accessibilityRole="image"
      accessibilityLabel={verso ? 'Dos de la carte grise : marque, énergie, puissance, places' : 'Devant de la carte grise : immatriculation et titulaire'}>
      <Svg width="100%" height="100%" viewBox="0 0 300 196" preserveAspectRatio="xMidYMid meet">
        <Path d="M4 34V12a8 8 0 0 1 8-8h22M266 4h22a8 8 0 0 1 8 8v22M296 162v22a8 8 0 0 1-8 8h-22M34 192H12a8 8 0 0 1-8-8v-22"
          fill="none" stroke={ORANGE} strokeWidth={5} strokeLinecap="round" />
        <FondCarte />
        {verso ? (
          <>
            <SvgText x={150} y={36} fontSize={8.5} fontFamily={F.tresGras} fontWeight="700" fill={ETIQUETTE} textAnchor="middle">CARACTÉRISTIQUES DU VÉHICULE</SvgText>
            <Champ x={30} y={52} etiquette="Genre" valeur="VP" />
            <Champ x={92} y={52} etiquette="Marque" valeur="TOYOTA" lu largeur={60} />
            <Champ x={190} y={52} etiquette="Appellation commerciale" valeur="COROLLA" largeur={60} />
            <Champ x={30} y={84} etiquette="Énergie" valeur="ESSENCE" lu largeur={52} />
            <Champ x={92} y={84} etiquette="Puissance fiscale" valeur="8 CV" lu largeur={38} />
            <Champ x={190} y={84} etiquette="Places assises" valeur="5" lu largeur={22} />
            <Champ x={30} y={116} etiquette="Catégorie" valeur="Véhicule Particulier" lu largeur={110} />
            <Champ x={190} y={116} etiquette="Cylindrée" valeur="1 600" lu largeur={38} />
            <Rect x={26} y={150} width={248} height={18} rx={2} fill="#FFFFFF" fillOpacity={0.55} />
            <SvgText x={32} y={162} fontSize={8} fontFamily="monospace" fill={VALEUR}>{'SN<<1000000000<<NOM<<PRENOM<<<<<'}</SvgText>
          </>
        ) : (
          <>
            <SvgText x={28} y={46} fontSize={22} fontFamily={F.tresGras} fontWeight="700" fill="#E0473A">SN</SvgText>
            <SvgText x={156} y={36} fontSize={10} fontFamily={F.tresGras} fontWeight="700" fill={ETIQUETTE} textAnchor="middle">RÉPUBLIQUE DU SÉNÉGAL</SvgText>
            <SvgText x={156} y={46} fontSize={6.2} fontFamily={F.gras} fill={VALEUR} textAnchor="middle">{'CERTIFICAT D\'IMMATRICULATION'}</SvgText>
            <Drapeau x={248} y={28} />
            <Champ x={30} y={64} etiquette="N° Immatriculation" valeur="AA-123-BB" lu largeur={56} />
            <Champ x={108} y={64} etiquette="Date 1re mise en circulation" valeur="01/01/2015" />
            <Champ x={208} y={64} etiquette="Date immatriculation" valeur="01/01/2020" />
            <Champ x={30} y={94} etiquette="N° Titulaire" valeur="1000000000" />
            <Champ x={108} y={94} etiquette="Titulaire" valeur="M. PRÉNOM NOM" lu largeur={90} />
            <Champ x={30} y={124} etiquette="N° immat précédente" valeur="DK-0000" />
            <Champ x={108} y={124} etiquette="Adresse, Commune" valeur="Dakar, Dakar" />
            <Path d="M34 166c6-14 9 4 14-6s6-10 9 0 8-2 14-6" fill="none" stroke={VALEUR} strokeWidth={1.2} strokeLinecap="round" />
            <Champ x={108} y={152} etiquette="Région / Département" valeur="DK/01" />
          </>
        )}
      </Svg>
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

/**
 * Photo : `appareil` ouvre directement l'appareil photo arrière. Sur le web, `capture` ouvre l'appareil
 * photo du téléphone (un ordinateur propose un fichier). Appareil refusé : la galerie.
 * `galerie` ouvre la galerie (sur le web, le sélecteur de fichiers, sans `capture`). null si annulée.
 */
async function prendrePhoto(source: 'appareil' | 'galerie'): Promise<Photo | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false, cameraType: ImagePicker.CameraType.back };
  const appareil = source === 'appareil' && (await ImagePicker.requestCameraPermissionsAsync()).granted;
  const choix = appareil ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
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

  // « Photo » ouvre directement l'appareil photo, comme chez Wave ; « Galerie » pour une photo déjà prise.
  const ajouter = async (source: 'appareil' | 'galerie') => {
    const photo = await prendrePhoto(source);
    if (!photo) return;
    if (etape.nom === 'recto') setEtape({ nom: 'verso', recto: photo });
    else if (etape.nom === 'verso') await lire(etape.recto, photo);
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

  // Deux écrans distincts : le devant, puis le dos. Une consigne claire, le dessin de la face ; galerie et « à la main » à chaque écran.
  const verso = etape.nom === 'verso';
  const pied = (
    <View style={{ flex: 1, gap: 10 }}>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID={verso ? 'photo-verso' : 'photo-recto'} libelle={verso ? 'PHOTO DU DOS' : 'PHOTO DU DEVANT'} icone="appareil" surAppui={() => void ajouter('appareil')} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID={verso ? 'galerie-verso' : 'galerie-recto'} libelle="CHOISIR DANS LA GALERIE" icone="image" ton="bleu" surAppui={() => void ajouter('galerie')} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID="saisir-main" libelle="REMPLIR À LA MAIN" icone="crayon" ton="gris" surAppui={aLaMain} />
      </View>
    </View>
  );
  return (
    <EcranCarte titre={verso ? 'Carte grise · 2 sur 2' : 'Carte grise · 1 sur 2'} surRetour={retour} surFermer={accueil} pied={pied} gap={18}>
      {verso && (
        <View testID="face-recto" accessible accessibilityLabel="Devant : photo prise" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Icone nom="coche" taille={20} couleur={C.vert} epaisseur={3} />
          <Texte style={{ fontSize: 16, fontFamily: F.gras, color: C.vert }}>Devant : photo prise</Texte>
          <Pressable testID="face-recto-refaire" accessibilityRole="button" accessibilityLabel="Refaire la photo du devant" hitSlop={12}
            onPress={() => setEtape({ nom: 'recto' })}>
            <Texte style={{ fontSize: 16, fontFamily: F.gras, color: V3.bleu, textDecorationLine: 'underline' }}>Refaire</Texte>
          </Pressable>
        </View>
      )}
      <Texte accessibilityRole="header" style={{ fontSize: 24, lineHeight: 31, fontFamily: F.tresGras, color: V3.bleu }}>
        {verso ? 'Retournez la carte et prenez le dos en photo' : 'Prenez en photo le devant de votre carte grise'}
      </Texte>
      <DessinCarte verso={verso} />
      <Texte testID="consigne" style={{ fontSize: 17, lineHeight: 24, color: C.encre }}>
        Posez la carte à plat, dans un endroit éclairé. Toute la carte doit être visible.
      </Texte>
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  cadre: { width: '100%', aspectRatio: 1.45, maxHeight: 230, borderRadius: 20, backgroundColor: '#10153F', padding: 12, alignSelf: 'center' },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  face: { flexGrow: 1, flexBasis: 120, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 56, paddingHorizontal: 7, borderRadius: 16, borderWidth: 2, borderColor: V3.gris, backgroundColor: C.blanc },
  facePrise: { borderColor: C.vert, backgroundColor: '#F6FFF2' },
  faceMaintenant: { borderWidth: 3, borderColor: C.orange },
  rond: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  coche: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(31,107,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  rondJaune: { width: 96, height: 96, borderRadius: 48, backgroundColor: V3.jaune, alignItems: 'center', justifyContent: 'center' },
});
