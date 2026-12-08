import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { appeler, type Contrat, type Panne } from '../../api/client';
import { useApiComplete } from '../../api/ContexteApi';
import { accueil, retour } from '../../session/navigation';
import { formaterDate } from '../../objets/outils';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import {
  CarteContratSinistre, Case, DessinVoiture, Deux, EtapesSinistre, OuiNon, stylesSinistre, TitreQuestion, Tuiles,
} from '../../sinistres/composants';
import {
  CONSTATS, construireDemande, envoyerPhoto, formaterHeure, libelleConstat, libelleType, libelleZones, PHOTOS_MAX, saisieVide,
  TEMOINS_MAX, TYPES, verifierEtape, zonesTuiles, type Erreurs, type Saisie, type Zone,
} from '../../sinistres/outils';
import { lieuIci } from '../../sinistres/position';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { BoutonPilule, EcranCarte, estVehiculeMoto, Note, V3 } from '../../ui/v3';

type Etape = 1 | 2 | 3 | 4;

/** Déclarer un sinistre (maquettes V3 « Sinistres › 1, 2, 3, vérifier ») sur un contrat du client : « ?contrat= ». */
export default function DeclarerSinistre() {
  const { contrat: contratId } = useLocalSearchParams<{ contrat: string }>();
  const api = useApiComplete();
  const jour = aujourdhui();
  const [contrat, setContrat] = useState<Contrat | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [etape, setEtape] = useState<Etape>(1);
  const [saisie, setSaisie] = useState<Saisie>(() => saisieVide(dateCourte(jour)));
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [confirme, setConfirme] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [ici, setIci] = useState<{ enCours: boolean; message: string | null }>({ enCours: false, message: null });

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.client.GET('/contrats/{id}', { params: { path: { id: contratId } } }));
    if (r.ok) setContrat(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setMessage(r.panne.probleme.detail ?? 'Contrat introuvable.');
  }, [api, contratId]);
  useEffect(() => { charger(); }, [charger]);

  const precedent = useCallback(() => {
    setErreurs({});
    if (etape > 1) setEtape((e) => (e - 1) as Etape); else retour();
  }, [etape]);
  useEffect(() => {
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => { precedent(); return true; });
    return () => abonnement.remove();
  }, [precedent]);

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!contrat) return message ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{message}</MessageErreur></View> : <Chargement libelle="Chargement du contrat" />;

  const moto = estVehiculeMoto(contrat.vehicule);
  const maj = (champ: Partial<Saisie>, efface?: keyof Erreurs) => {
    setSaisie((s) => ({ ...s, ...champ }));
    if (efface) setErreurs((e) => ({ ...e, [efface]: undefined }));
  };
  const suivant = () => {
    if (etape === 4) return;
    const e = etape === 3 ? {} : verifierEtape(etape, saisie, jour, { debut: contrat.dateDebut, fin: contrat.dateFin });
    setErreurs(e);
    if (!Object.values(e).some(Boolean)) setEtape((etape + 1) as Etape);
  };
  async function localiser() {
    setIci({ enCours: true, message: null });
    const r = await lieuIci();
    if (r.ok) { maj({ lieu: r.lieu, position: r.position }, 'lieu'); setIci({ enCours: false, message: null }); }
    else setIci({ enCours: false, message: r.message });
  }
  const basculerZone = (z: Zone) => maj({ zones: saisie.zones.includes(z) ? saisie.zones.filter((x) => x !== z) : [...saisie.zones, z] });

  async function choisirPhoto(camera: boolean) {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    let choix: ImagePicker.ImagePickerResult;
    if (camera) {
      const droit = await ImagePicker.requestCameraPermissionsAsync();
      choix = droit.granted ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    } else {
      choix = await ImagePicker.launchImageLibraryAsync(options);
    }
    const a = choix.canceled ? null : choix.assets?.[0];
    if (!a) return;
    setSaisie((s) => (s.photos.length >= PHOTOS_MAX ? s : { ...s, photos: [...s.photos, { uri: a.uri, fichier: a.file ?? undefined, type: a.mimeType ?? undefined }] }));
  }
  const ajouterPhoto = () => {
    if (Platform.OS === 'web') { choisirPhoto(false); return; }
    Alert.alert('Ajouter une photo', undefined, [
      { text: 'Prendre une photo', onPress: () => choisirPhoto(true) },
      { text: 'Choisir dans la galerie', onPress: () => choisirPhoto(false) },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };

  async function envoyer() {
    setMessage(null);
    setEnvoi(true);
    const r = await appeler(() => api.client.POST('/contrats/{id}/sinistres', { params: { path: { id: contrat!.id } }, body: construireDemande(saisie) }));
    if (!r.ok) {
      setEnvoi(false);
      if (r.panne.type !== 'saisie') { setPanne(r.panne); return; }
      const p = r.panne.probleme;
      const date = p.erreurs?.find((e) => e.champ === 'date');
      if (date) { setErreurs({ date: p.detail ?? date.message }); setEtape(1); return; }
      setMessage(p.detail ?? 'Vérifiez les informations.');
      return;
    }
    let echecs = 0;
    for (const photo of saisie.photos) if (await envoyerPhoto(api, r.donnees.id, photo)) echecs += 1;
    setEnvoi(false);
    router.replace({ pathname: '/sinistres/envoye', params: { numero: r.donnees.numero, compagnie: contrat!.compagnie.code, nom: contrat!.compagnie.nom, echecs: String(echecs) } });
  }

  const pied = (
    <>
      <BoutonPilule libelle="RETOUR" icone="retour" ton="gris" surAppui={precedent} />
      {etape < 4
        ? <BoutonPilule testID="suivant" libelle={etape === 3 ? 'VÉRIFIER' : 'SUIVANT'} icone={etape === 3 ? 'coche' : 'fleche'} flex={1.3} surAppui={suivant} />
        : <BoutonPilule testID="envoyer" libelle={envoi ? 'ENVOI…' : 'ENVOYER'} icone="envoi" flex={1.3} desactive={!confirme || envoi} surAppui={envoyer} />}
    </>
  );

  return (
    <EcranCarte titre={etape === 4 ? 'Vérifier' : 'Déclarer un sinistre'} surRetour={precedent} surFermer={accueil} pied={pied}>
      {message && <MessageErreur>{message}</MessageErreur>}
      {etape !== 4 && <EtapesSinistre etape={etape} />}

      {etape === 1 && (
        <>
          <CarteContratSinistre contrat={contrat} moto={moto} />
          <TitreQuestion>Que s'est-il passé ?</TitreQuestion>
          <Tuiles prefixe="type" choix={TYPES.map((t) => ({ ...t, code: t.code }))} valeur={saisie.type} erreur={erreurs.type}
            surChoix={(type) => maj({ type }, 'type')} />
          <TitreQuestion>Quand ?</TitreQuestion>
          <Deux>
            <Case testID="champ-date" icone="calendrier" libelle="Date" requis erreur={erreurs.date} value={saisie.date} keyboardType="number-pad" maxLength={10}
              placeholder="JJ/MM/AAAA" onChangeText={(t) => maj({ date: formaterDate(t) }, 'date')} />
            <Case testID="champ-heure" icone="horloge" libelle="Heure" requis erreur={erreurs.heure} value={saisie.heure} keyboardType="number-pad" maxLength={5}
              placeholder="18:30" onChangeText={(t) => maj({ heure: formaterHeure(t) }, 'heure')} />
          </Deux>
          <TitreQuestion>Où ?</TitreQuestion>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Case testID="champ-lieu" icone="lieu" libelle="Lieu" requis erreur={erreurs.lieu ?? ici.message ?? undefined} value={saisie.lieu} maxLength={200}
              placeholder="Rond-point Sahm, Dakar" onChangeText={(t) => { maj({ lieu: t }, 'lieu'); setIci((x) => ({ ...x, message: null })); }} />
            <Pressable testID="ici" accessibilityRole="button" accessibilityLabel="Utiliser ma position" disabled={ici.enCours} onPress={localiser}
              style={({ pressed }) => [s.ici, pressed && { opacity: 0.8 }]}>
              {ici.enCours ? <ActivityIndicator color={V3.bleu} /> : <Icone nom="viser" taille={22} couleur={V3.bleu} epaisseur={2} />}
              <Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: V3.bleu }}>Ici</Texte>
            </Pressable>
          </View>
        </>
      )}

      {etape === 2 && (
        <>
          <TitreQuestion>Qui conduisait ?</TitreQuestion>
          <Tuiles prefixe="conducteur" colonnes={2} hauteur={80} valeur={saisie.autreConducteur}
            choix={[{ code: false, libelle: 'Moi', icone: 'personne', couleur: V3.bleu }, { code: true, libelle: 'Une autre personne', icone: 'groupe', couleur: '#5A5F73' }]}
            surChoix={(autreConducteur) => maj({ autreConducteur })} />
          {!saisie.autreConducteur && <Note icone="info">Une autre personne : son nom, son téléphone et son numéro de permis vous seront demandés.</Note>}
          {saisie.autreConducteur && (
            <View style={stylesSinistre.encadre}>
              <Case testID="champ-conducteur-nom" icone="personne" libelle="Nom du conducteur" requis erreur={erreurs.conducteurNom} value={saisie.conducteurNom}
                maxLength={100} onChangeText={(t) => maj({ conducteurNom: t }, 'conducteurNom')} />
              <Deux>
                <Case testID="champ-conducteur-tel" icone="combine" libelle="Téléphone" requis erreur={erreurs.conducteurTelephone} value={saisie.conducteurTelephone}
                  keyboardType="phone-pad" maxLength={20} onChangeText={(t) => maj({ conducteurTelephone: t }, 'conducteurTelephone')} />
                <Case icone="papiers" libelle="N° de permis" value={saisie.conducteurPermis} maxLength={30} onChangeText={(t) => maj({ conducteurPermis: t })} />
              </Deux>
            </View>
          )}

          <TitreQuestion>Un autre véhicule est touché ?</TitreQuestion>
          <OuiNon prefixe="autre-vehicule" valeur={saisie.autreVehicule} erreur={erreurs.autreVehicule} surChoix={(autreVehicule) => maj({ autreVehicule }, 'autreVehicule')} />
          {saisie.autreVehicule && (
            <View style={stylesSinistre.encadre}>
              <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>L'autre véhicule</Texte>
              <Case testID="champ-tiers-immat" icone="plaque" libelle="Immatriculation" requis erreur={erreurs.tiersImmatriculation} value={saisie.tiersImmatriculation}
                autoCapitalize="characters" autoCorrect={false} maxLength={30} placeholder="DK 123 AB"
                onChangeText={(t) => maj({ tiersImmatriculation: t.toUpperCase() }, 'tiersImmatriculation')} />
              <Case icone="bouclierVide" libelle="Son assureur" value={saisie.tiersAssureur} maxLength={100} placeholder="AXA, Allianz…" onChangeText={(t) => maj({ tiersAssureur: t })} />
              <Deux>
                <Case icone="personne" libelle="Conducteur" value={saisie.tiersConducteur} maxLength={100} onChangeText={(t) => maj({ tiersConducteur: t })} />
                <Case icone="combine" libelle="Téléphone" erreur={erreurs.tiersTelephone} value={saisie.tiersTelephone} keyboardType="phone-pad" maxLength={20}
                  onChangeText={(t) => maj({ tiersTelephone: t }, 'tiersTelephone')} />
              </Deux>
            </View>
          )}

          <TitreQuestion>Des blessés ?</TitreQuestion>
          <OuiNon prefixe="blesses" valeur={saisie.blesses} erreur={erreurs.blesses} surChoix={(blesses) => maj({ blesses }, 'blesses')} />
          {saisie.blesses && <Note icone="combine" fond="#FFE7E6" couleur={C.rouge}>En cas de blessé, appelez d'abord les secours (SAMU 1515, pompiers 18).</Note>}

          <TitreQuestion>Qui a constaté ?</TitreQuestion>
          <Tuiles prefixe="constat" choix={CONSTATS} valeur={saisie.constat} colonnes={2} hauteur={64} enLigne erreur={erreurs.constat}
            surChoix={(constat) => maj({ constat }, 'constat')} />

          <TitreQuestion sous="Facultatif">Un témoin ?</TitreQuestion>
          {saisie.temoins.map((t, i) => (
            <View key={i} style={stylesSinistre.encadre}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>{`Témoin ${i + 1}`}</Texte>
                <Pressable accessibilityRole="button" accessibilityLabel={`Retirer le témoin ${i + 1}`} hitSlop={8}
                  onPress={() => maj({ temoins: saisie.temoins.filter((_, j) => j !== i) }, 'temoins')} style={s.retirer}>
                  <Icone nom="poubelle" taille={18} couleur={C.rouge} epaisseur={2} />
                </Pressable>
              </View>
              <Deux>
                <Case testID={`champ-temoin-nom-${i}`} icone="personne" libelle="Nom" requis value={t.nom} maxLength={100}
                  onChangeText={(v) => maj({ temoins: saisie.temoins.map((x, j) => (j === i ? { ...x, nom: v } : x)) }, 'temoins')} />
                <Case icone="combine" libelle="Téléphone" value={t.telephone} keyboardType="phone-pad" maxLength={20}
                  onChangeText={(v) => maj({ temoins: saisie.temoins.map((x, j) => (j === i ? { ...x, telephone: v } : x)) }, 'temoins')} />
              </Deux>
            </View>
          ))}
          {!!erreurs.temoins && <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.rouge }}>{erreurs.temoins}</Texte>}
          {saisie.temoins.length < TEMOINS_MAX && (
            <Pressable testID="ajouter-temoin" accessibilityRole="button" onPress={() => maj({ temoins: [...saisie.temoins, { nom: '', telephone: '' }] })} style={stylesSinistre.ajouter}>
              <Icone nom="plus" taille={20} couleur={V3.bleu} epaisseur={2.4} />
              <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: V3.bleu }}>Ajouter un témoin</Texte>
            </Pressable>
          )}
        </>
      )}

      {etape === 3 && (
        <>
          <TitreQuestion sous="Touchez les endroits touchés">{`Où votre ${moto ? 'moto' : 'voiture'} est-elle abîmée ?`}</TitreQuestion>
          <DessinVoiture zones={saisie.zones} surChoix={basculerZone} moto={moto} />
          <Tuiles prefixe="zone" choix={zonesTuiles(moto)} valeur={saisie.zones} hauteur={76} multiple surChoix={basculerZone} />
          <TitreQuestion sous="Les dégâts, l'autre véhicule, le constat">Photos</TitreQuestion>
          <View style={s.photos}>
            {saisie.photos.map((p, i) => (
              <View key={p.uri + i} style={s.photo}>
                <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} accessibilityLabel={`Photo ${i + 1}`} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Retirer la photo ${i + 1}`} hitSlop={8} style={s.retirerPhoto}
                  onPress={() => maj({ photos: saisie.photos.filter((_, j) => j !== i) })}>
                  <Icone nom="fermer" taille={13} couleur={C.blanc} epaisseur={3} />
                </Pressable>
              </View>
            ))}
            {saisie.photos.length < PHOTOS_MAX && (
              <Pressable testID="ajouter-photo" accessibilityRole="button" accessibilityLabel="Ajouter une photo" onPress={ajouterPhoto} style={[s.photo, s.ajouterPhoto]}>
                <Icone nom="appareil" taille={28} couleur="#B3420C" epaisseur={2} />
                <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: '#B3420C' }}>Ajouter</Texte>
              </Pressable>
            )}
          </View>
          <TitreQuestion sous="Facultatif">En quelques mots</TitreQuestion>
          <View style={s.zoneTexte}>
            <Texte style={{ fontSize: 12, color: C.gris }}>Ce qui s'est passé</Texte>
            <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="champ-circonstances" accessibilityLabel="Ce qui s'est passé" multiline maxLength={1000} value={saisie.circonstances}
              onChangeText={(t) => maj({ circonstances: t })} placeholder="Par exemple : le taxi a freiné d'un coup au rond-point."
              placeholderTextColor="#8A8E99" style={s.texteLibre} />
          </View>
        </>
      )}

      {etape === 4 && (
        <>
          <CarteContratSinistre contrat={contrat} moto={moto} />
          <Bloc titre="Ce qui s'est passé" surModifier={() => setEtape(1)} lignes={[
            ['Type', libelleType(saisie.type!)], ['Quand', `${saisie.date} à ${saisie.heure}`], ['Où', saisie.lieu.trim()],
          ]} />
          <Bloc titre="Les personnes" surModifier={() => setEtape(2)} lignes={[
            ['Conducteur', saisie.autreConducteur ? saisie.conducteurNom.trim() : 'Moi'],
            ['Autre véhicule', saisie.autreVehicule ? [saisie.tiersImmatriculation.trim(), saisie.tiersAssureur.trim()].filter(Boolean).join(' · ') : 'Non'],
            ['Blessés', saisie.blesses ? 'Oui' : 'Non'], ['Constat', libelleConstat(saisie.constat!)],
            ['Témoin', saisie.temoins.length ? saisie.temoins.map((t) => t.nom.trim()).join(', ') : 'Aucun'],
          ]} />
          <Bloc titre="Dégâts" surModifier={() => setEtape(3)} lignes={[
            ['Endroits', libelleZones(saisie.zones)], ['Photos', String(saisie.photos.length)],
            ...(saisie.circonstances.trim() ? [['En quelques mots', resume(saisie.circonstances)] as [string, string]] : []),
          ]} />
          <Pressable testID="confirmer" accessibilityRole="checkbox" accessibilityState={{ checked: confirme }} onPress={() => setConfirme((c) => !c)} style={s.confirmer}>
            <View style={[s.caseCocher, confirme && { backgroundColor: V3.bleu, borderColor: V3.bleu }]}>
              {confirme && <Icone nom="coche" taille={16} couleur={C.blanc} epaisseur={3} />}
            </View>
            <Texte style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>Je confirme que ces informations sont exactes.</Texte>
          </Pressable>
        </>
      )}
    </EcranCarte>
  );
}

function resume(t: string): string {
  const x = t.trim().replace(/\s+/g, ' ');
  return x.length > 26 ? `${x.slice(0, 24).trimEnd()}…` : x;
}

function Bloc({ titre, lignes, surModifier }: { titre: string; lignes: [string, string][]; surModifier: () => void }) {
  return (
    <View style={s.bloc}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Texte accessibilityRole="header" style={{ fontSize: 14, fontFamily: F.tresGras, color: V3.bleu }}>{titre}</Texte>
        <Pressable accessibilityRole="button" accessibilityLabel={`Modifier : ${titre}`} onPress={surModifier} style={s.modifier}>
          <Icone nom="crayon" taille={16} couleur={V3.bleu} epaisseur={2} />
          <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: V3.bleu }}>Modifier</Texte>
        </Pressable>
      </View>
      {lignes.map(([a, b]) => (
        <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
          <Texte numberOfLines={1} style={{ flexShrink: 0, fontSize: 13, color: C.gris }}>{a}</Texte>
          <Texte numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, fontFamily: F.gras, textAlign: 'right' }}>{b}</Texte>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  retirer: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  ici: { width: 64, minHeight: 58, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, backgroundColor: V3.lavande, alignItems: 'center', justifyContent: 'center', gap: 2 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { flexBasis: '30%', flexGrow: 0, aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: '#D9DEE8' },
  ajouterPhoto: { borderWidth: 2, borderStyle: 'dashed', borderColor: C.orange, backgroundColor: '#FFF4EE', alignItems: 'center', justifyContent: 'center', gap: 4 },
  retirerPhoto: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(20,28,107,0.85)', alignItems: 'center', justifyContent: 'center' },
  zoneTexte: { gap: 4, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: C.ligne, borderRadius: 14 },
  texteLibre: { flexShrink: 1, minWidth: 0, minHeight: 72, padding: 0, fontSize: 15, fontFamily: F.demi, color: C.encre, textAlignVertical: 'top' },
  bloc: { gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.ligne },
  modifier: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 4 },
  confirmer: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: V3.doux },
  caseCocher: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: V3.pointille, backgroundColor: C.blanc, alignItems: 'center', justifyContent: 'center' },
});
