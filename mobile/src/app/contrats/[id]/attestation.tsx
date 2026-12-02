import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, type Contrat, type Panne } from '../../../api/client';
import { useApiComplete } from '../../../api/ContexteApi';
import { accueil, retour } from '../../../session/navigation';
import { dateCourte } from '../../../simulation/offres';
import { formaterMontant } from '../../../simulation/regles';
import { nomMoyen, ouvrirAttestation } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone } from '../../../ui/Icone';
import { BoutonPrincipal, MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';
import { CodeQr, Note, Protections, useEtroit } from '../../../ui/v3';
import { useJournal } from '../../../suivi/ContexteJournal';

const STATUTS: Record<Contrat['statut'], string> = { ACTIF: 'Active', EXPIRE: 'Terminée', ANNULE: 'Annulée', EN_ATTENTE_PAIEMENT: 'En attente' };

/**
 * Attestation (maquette V3 « attestation ») : QR code à montrer lors d'un contrôle, téléchargement
 * du PDF. « nouveau » : on arrive du paiement (« Vous êtes assuré »).
 */
export default function Attestation() {
  const etroit = useEtroit();
  const { id, nouveau } = useLocalSearchParams<{ id: string; nouveau?: string }>();
  const api = useApiComplete();
  const noter = useJournal();
  const marges = useSafeAreaInsets();
  const [contrat, setContrat] = useState<Contrat | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [telechargement, setTelechargement] = useState(false);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.client.GET('/contrats/{id}', { params: { path: { id } } }));
    if (r.ok) setContrat(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setErreur(r.panne.probleme.detail ?? 'Contrat introuvable.');
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!contrat) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement de l'attestation" />;

  const telecharger = async (partager: boolean) => {
    setErreur(null);
    setTelechargement(true);
    const ok = await ouvrirAttestation(api, contrat, partager);
    setTelechargement(false);
    if (ok) noter('attestation_telechargee', { partage: partager });
    if (!ok) setErreur("L'attestation n'a pas pu être téléchargée. Vérifiez votre connexion et réessayez.");
  };
  const garanties = contrat.lignes.filter((l) => l.statut === 'ACCORDEE');

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <ScrollView contentContainerStyle={[s.contenu, { paddingTop: marges.top + 12 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={nouveau ? accueil : retour} style={s.icone}>
            <Icone nom="retour" taille={24} couleur={C.encre} epaisseur={2.2} />
          </Pressable>
          <Pressable testID="accueil" accessibilityRole="button" accessibilityLabel="Retour à l'accueil" onPress={accueil} style={s.icone}>
            <Icone nom="maison" taille={24} couleur={C.bleu} epaisseur={2.1} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={s.coche}><Icone nom={nouveau ? 'coche' : 'qr'} taille={24} couleur={C.vert} epaisseur={2.4} /></View>
          <View style={{ flex: 1 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 22, fontFamily: F.tresGras, color: C.bleu }}>{nouveau ? 'Vous êtes assuré' : 'Attestation'}</Texte>
            {contrat.paiement && (
              <Texte style={{ fontSize: 13, color: C.gris }}>{`Paiement ${nomMoyen(contrat.paiement.moyen)} reçu · ${formaterMontant(contrat.totalPaye)} F`}</Texte>
            )}
          </View>
        </View>

        <View testID="attestation" style={s.carte}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Texte style={{ fontSize: 13, fontFamily: F.gras, letterSpacing: 0.6, color: C.blanc }}>ATTESTATION D'ASSURANCE</Texte>
            <View style={s.statut}><Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.blanc }}>{STATUTS[contrat.statut]}</Texte></View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={s.qr}><CodeQr valeur={contrat.numero} taille={etroit ? 118 : 150} /></View>
            <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
              <Info libelle="Véhicule" valeur={contrat.vehicule.immatriculation} grand />
              <Info libelle="Assureur" valeur={contrat.compagnie.nom} />
              <Info libelle="Valable" valeur={`${dateCourte(contrat.dateDebut)} → ${dateCourte(contrat.dateFin)}`} />
            </View>
          </View>
          <Texte testID="numero-attestation" style={{ fontSize: 11, color: '#B7BCD8' }}>{`N° ${contrat.numero} · à présenter lors d'un contrôle`}</Texte>
        </View>

        <Protections lignes={garanties} />
        <Note icone="qr" taille={28}>Montrez ce QR code en cas de contrôle de police.</Note>
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
      </ScrollView>
      {contrat.attestationDisponible && (
        <View style={[s.pied, { paddingBottom: Math.max(marges.bottom, 16) + 8 }]}>
          <BoutonPrincipal testID="telecharger" libelle={telechargement ? 'Un instant…' : 'Télécharger'} icone="telecharger" desactive={telechargement} surAppui={() => telecharger(false)} />
          <Pressable testID="partager" accessibilityRole="button" onPress={() => telecharger(true)} style={s.partager}>
            <Icone nom="partager" taille={20} couleur={C.bleu} epaisseur={2} />
            <Texte style={{ fontSize: 15, fontFamily: F.demi, color: C.bleu }}>Partager</Texte>
          </Pressable>
          {nouveau && (
            <Pressable testID="retour-accueil" accessibilityRole="button" onPress={accueil} style={s.partager}>
              <Icone nom="maison" taille={20} couleur={C.bleu} epaisseur={2} />
              <Texte style={{ fontSize: 15, fontFamily: F.demi, color: C.bleu }}>Retour à l'accueil</Texte>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function Info({ libelle, valeur, grand }: { libelle: string; valeur: string; grand?: boolean }) {
  return (
    <View>
      <Texte style={{ fontSize: 12, color: '#B7BCD8' }}>{libelle}</Texte>
      <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: grand ? 15 : 12, fontFamily: F.gras, color: C.blanc }}>{valeur}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingBottom: 16, gap: 18 },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginHorizontal: -10 },
  coche: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EFFFE6', alignItems: 'center', justifyContent: 'center' },
  carte: { borderRadius: 20, backgroundColor: C.bleu, padding: 18, gap: 14 },
  statut: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.15)' },
  qr: { backgroundColor: C.blanc, borderRadius: 12, padding: 8 },
  pied: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.ligne, backgroundColor: C.blanc, gap: 4 },
  partager: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
