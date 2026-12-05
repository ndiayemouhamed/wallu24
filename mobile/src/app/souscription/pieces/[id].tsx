import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { appeler, type Panne, type TypePiece } from '../../../api/client';
import { useApiComplete } from '../../../api/ContexteApi';
import { accueil, retour } from '../../../session/navigation';
import { envoyerPiece, PIECES, piecesAFournir, piecesFacultatives, sousTitrePieces } from '../../../souscription/outils';
import { useSimulation } from '../../../simulation/ContexteSimulation';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone } from '../../../ui/Icone';
import { MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';
import { BoutonPilule, EcranCarte, EtapesSouscription, IllustrationPiece, Note, V3 } from '../../../ui/v3';
import { useJournal } from '../../../suivi/ContexteJournal';

/**
 * Pièces justificatives (P31) : celles exigées pour le produit (carte grise par défaut), et la pièce
 * d'identité, facultative sauf si le produit l'exige (décision du 05/12/2026). Les photos de la carte
 * grise prises au début de la simulation sont envoyées d'elles-mêmes.
 */
export default function Pieces() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApiComplete();
  const noter = useJournal();
  const [deposees, setDeposees] = useState<TypePiece[] | null>(null);
  // Pièces exigées pour ce produit, réglées dans le back office (BO-T6).
  const [requises, setRequises] = useState<TypePiece[]>(PIECES.map((p) => p.type));
  const [enCours, setEnCours] = useState<TypePiece | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const { carteGrise } = useSimulation();
  const dejaEnvoyees = useRef(false);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.client.GET('/souscriptions/devis/{id}', { params: { path: { id } } }));
    if (r.ok) { setDeposees(r.donnees.piecesDeposees); setRequises(r.donnees.piecesRequises); }
    else if (r.panne.type === 'saisie') setErreur(r.panne.probleme.detail ?? 'Devis introuvable.');
    else setPanne(r.panne);
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);

  // Photos de la carte grise prises au début du parcours : déposées une fois, sans rien demander.
  useEffect(() => {
    if (!deposees || !carteGrise || dejaEnvoyees.current) return;
    dejaEnvoyees.current = true;
    const aEnvoyer = ([['CARTE_GRISE_RECTO', carteGrise.recto], ['CARTE_GRISE_VERSO', carteGrise.verso]] as const)
      .filter(([type]) => !deposees.includes(type));
    void (async () => {
      for (const [type, photo] of aEnvoyer) {
        setEnCours(type);
        const p = await envoyerPiece(api, id, type, photo.file ?? photo.uri, photo.typeMime);
        setEnCours(null);
        if (!p) setDeposees((d) => [...(d ?? []).filter((t) => t !== type), type]);
      }
    })();
  }, [deposees, carteGrise, api, id]);

  const envoyer = async (type: TypePiece, camera: boolean) => {
    setErreur(null);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    let choix: ImagePicker.ImagePickerResult;
    if (camera) {
      const droit = await ImagePicker.requestCameraPermissionsAsync();
      choix = droit.granted ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    } else {
      choix = await ImagePicker.launchImageLibraryAsync(options);
    }
    if (choix.canceled || !choix.assets?.[0]) return;
    const photo = choix.assets[0];
    setEnCours(type);
    const p = await envoyerPiece(api, id, type, photo.file ?? photo.uri, photo.mimeType ?? undefined);
    setEnCours(null);
    if (!p) {
      setDeposees((d) => [...(d ?? []).filter((t) => t !== type), type]);
    } else if (p.type === 'saisie') {
      setErreur(p.probleme.code === 'FICHIER_TROP_VOLUMINEUX' ? 'Photo trop lourde (5 Mo au plus) : reprenez-la.'
        : p.probleme.code === 'TYPE_MEDIA_NON_SUPPORTE' ? 'Format refusé : envoyez une photo (JPEG, PNG) ou un PDF.'
          : p.probleme.code === 'DEVIS_EXPIRE' ? (p.probleme.detail ?? 'Ce devis a expiré : revenez au devis pour recalculer le prix.')
            : p.probleme.detail ?? "La photo n'a pas pu être enregistrée.");
    } else if (p.type === 'reseau') {
      setErreur("Pas de connexion : la photo n'a pas été envoyée. Réessayez.");
    } else if (p.type === 'serveur') {
      setErreur(`La photo n'a pas pu être enregistrée (référence ${p.reference}). Réessayez.`);
    } else {
      setErreur('Trop de demandes : patientez une minute puis réessayez.');
    }
  };

  // Sur téléphone : appareil photo ou galerie ; sur le web : choix d'un fichier.
  const ajouter = (type: TypePiece) => {
    if (Platform.OS === 'web') { envoyer(type, false); return; }
    Alert.alert('Ajouter la photo', undefined, [
      { text: 'Prendre une photo', onPress: () => envoyer(type, true) },
      { text: 'Choisir dans la galerie', onPress: () => envoyer(type, false) },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!deposees) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement" />;
  const aFournir = piecesAFournir(requises);
  const facultatives = piecesFacultatives(requises);
  const complet = aFournir.every((p) => deposees.includes(p.type));

  const tuile = (p: (typeof PIECES)[number]) => {
    const ok = deposees.includes(p.type);
    const envoi = enCours === p.type;
    return (
      <Pressable key={p.type} testID={`piece-${p.type}`} accessibilityRole="button"
        accessibilityLabel={`${p.titre}, ${p.face} : ${ok ? 'photo ajoutée, toucher pour refaire' : 'prendre en photo'}`}
        disabled={!!enCours} onPress={() => ajouter(p.type)} style={[s.tuile, ok ? s.tuileOk : s.tuileVide]}>
        <IllustrationPiece identite={p.type.startsWith('PIECE')} recto={p.type.endsWith('RECTO')} />
        <Texte style={{ fontSize: 13, fontFamily: F.tresGras, textAlign: 'center', lineHeight: 16 }}>
          {`${p.titre}\n`}<Texte style={{ fontSize: 13, fontFamily: F.demi, color: C.gris }}>{p.face}</Texte>
        </Texte>
        <View testID={`photo-${p.type}`} style={[s.etat, { backgroundColor: ok ? V3.vertFond : V3.bleu }]}>
          {envoi ? <ActivityIndicator size="small" color={ok ? C.vert : C.blanc} />
            : <Icone nom={ok ? 'coche' : 'appareil'} taille={16} couleur={ok ? C.vert : C.blanc} epaisseur={2.4} />}
          <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: ok ? C.vert : C.blanc }}>{ok ? 'Ajoutée' : 'Photo'}</Texte>
        </View>
      </Pressable>
    );
  };

  const pied = (
    <>
      <BoutonPilule libelle="RETOUR" icone="retour" ton="gris" surAppui={retour} />
      <BoutonPilule testID="continuer" libelle="CONTINUER" icone="coche" flex={1.3} desactive={!complet || !!enCours}
        surAppui={() => { noter('pieces_deposees', { pieces: deposees?.length ?? 0 }); router.replace(`/souscription/paiement/${id}`); }} />
    </>
  );

  return (
    <EcranCarte titre="Pièces d'identification" surRetour={retour} surFermer={accueil} pied={pied} gap={14}>
      <EtapesSouscription active={1} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={s.carreAppareil}><Icone nom="appareil" taille={28} couleur={C.blanc} epaisseur={2} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texte accessibilityRole="header" style={{ fontSize: 20, fontFamily: F.tresGras, color: V3.bleu }}>Photos des papiers</Texte>
          <Texte style={{ fontSize: 13, color: C.gris }}>{sousTitrePieces(aFournir)}</Texte>
        </View>
      </View>
      <View style={s.grille}>{aFournir.map(tuile)}</View>
      {facultatives.length > 0 && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Texte style={{ fontSize: 15, fontFamily: F.tresGras, color: V3.bleu }}>Pièce d'identité</Texte>
            <View style={s.facultatif}><Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: V3.grisTexte }}>FACULTATIF</Texte></View>
          </View>
          <Texte style={{ fontSize: 13, color: C.gris }}>Vous pouvez l'ajouter maintenant ou plus tard.</Texte>
          <View style={s.grille}>{facultatives.map(tuile)}</View>
        </>
      )}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      <Note icone="info">Photo nette, papier en entier, sans reflet.</Note>
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  carreAppareil: { width: 52, height: 52, borderRadius: 14, backgroundColor: V3.bleu, alignItems: 'center', justifyContent: 'center' },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tuile: { width: '48%', flexGrow: 1, minHeight: 150, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tuileOk: { borderWidth: 3, borderColor: C.vert, backgroundColor: '#F6FFF2' },
  tuileVide: { borderWidth: 2, borderStyle: 'dashed', borderColor: V3.pointille, backgroundColor: C.blanc },
  facultatif: { height: 24, paddingHorizontal: 8, borderRadius: 999, backgroundColor: V3.gris, justifyContent: 'center' },
  etat: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 999 },
});
