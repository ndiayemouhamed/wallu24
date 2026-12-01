import * as ImagePicker from 'expo-image-picker';
import { accueil, retour } from '../../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Panne, type TypePiece } from '../../../api/client';
import { useApiComplete } from '../../../api/ContexteApi';
import { envoyerPiece, PIECES } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone } from '../../../ui/Icone';
import { BoutonPrincipal, EnteteSimple, MessageErreur, Pied, Texte } from '../../../ui/composants';
import { Chargement, Encart } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';

/** Pièces justificatives (maquette V3 Pièces) : carte grise et pièce d'identité, devant et dos (P31). */
export default function Pieces() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApiComplete();
  const [deposees, setDeposees] = useState<TypePiece[] | null>(null);
  const [enCours, setEnCours] = useState<TypePiece | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.client.GET('/souscriptions/devis/{id}', { params: { path: { id } } }));
    if (r.ok) setDeposees(r.donnees.piecesDeposees);
    else if (r.panne.type === 'saisie') setErreur(r.panne.probleme.detail ?? 'Devis introuvable.');
    else setPanne(r.panne);
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);

  const ajouter = async (type: TypePiece, camera: boolean) => {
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
          : p.probleme.code === 'DEVIS_EXPIRE' ? 'Ce devis a expiré : revenez au devis pour recalculer le prix.'
            : p.probleme.detail ?? "La photo n'a pas pu être enregistrée.");
    } else if (p.type === 'reseau') {
      setErreur("Pas de connexion : la photo n'a pas été envoyée. Réessayez.");
    } else if (p.type === 'serveur') {
      setErreur(`La photo n'a pas pu être enregistrée (référence ${p.reference}). Réessayez.`);
    } else {
      setErreur('Trop de demandes : patientez une minute puis réessayez.');
    }
  };

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!deposees) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement" />;
  const complet = PIECES.every((p) => deposees.includes(p.type));

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Pièces · étape 1 sur 2" surRetour={retour} surAccueil={accueil} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Photos des papiers</Texte>
        <View style={s.grille}>
          {PIECES.map((p) => {
            const ok = deposees.includes(p.type);
            const envoi = enCours === p.type;
            return (
              <View key={p.type} testID={`piece-${p.type}`} style={[s.tuile, ok && s.tuileOk]}>
                <View style={[s.rond, ok && { backgroundColor: C.vert }]}>
                  {envoi ? <ActivityIndicator color={C.bleu} /> : <Icone nom={ok ? 'coche' : 'objets'} taille={22} couleur={ok ? C.blanc : C.bleu} epaisseur={2.2} />}
                </View>
                <Texte style={{ fontSize: 14, fontFamily: F.tresGras, textAlign: 'center' }}>{p.titre}</Texte>
                <Texte style={{ fontSize: 12, color: C.gris }}>{ok ? `${p.face} · ajoutée` : p.face}</Texte>
                <Pressable testID={`photo-${p.type}`} accessibilityRole="button" accessibilityLabel={`${ok ? 'Remplacer' : 'Ajouter'} : ${p.titre}, ${p.face}`}
                  disabled={!!enCours} onPress={() => ajouter(p.type, Platform.OS !== 'web')} style={s.bouton}>
                  <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: C.bleu }}>{ok ? 'Remplacer' : 'Photo'}</Texte>
                </Pressable>
                {Platform.OS !== 'web' && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Choisir dans la galerie : ${p.titre}, ${p.face}`} disabled={!!enCours} onPress={() => ajouter(p.type, false)}>
                    <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.gris, textDecorationLine: 'underline' }}>Galerie</Texte>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        <Encart icone="exclamation"><Texte style={{ fontSize: 13, lineHeight: 18, color: C.gris }}>Photo nette, papier en entier, sans reflet. JPEG, PNG ou PDF, 5 Mo au plus.</Texte></Encart>
      </ScrollView>
      <Pied>
        <BoutonPrincipal testID="continuer" libelle="Continuer" icone="fleche" desactive={!complet || !!enCours}
          surAppui={() => router.replace(`/souscription/paiement/${id}`)} />
      </Pied>
    </View>
  );
}

const s = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tuile: { width: '47%', flexGrow: 1, minHeight: 150, padding: 12, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#C9CCD8', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tuileOk: { borderStyle: 'solid', borderColor: C.vert, backgroundColor: '#F4FFEE' },
  rond: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  bouton: { marginTop: 4, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.lavande, justifyContent: 'center' },
});
