import { accueil, retour } from '../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Contrat, type Panne } from '../../api/client';
import { useApiComplete } from '../../api/ContexteApi';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import { formaterMontant } from '../../simulation/regles';
import { echeance, ouvrirAttestation } from '../../souscription/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { BoutonPrincipal, BoutonSecondaire, EnteteSimple, MessageErreur, Pied, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, F } from '../../ui/theme';

const STATUTS: Record<Contrat['statut'], { libelle: string; couleur: string; fond: string }> = {
  ACTIF: { libelle: 'Active', couleur: C.vert, fond: '#EFFFE6' },
  EXPIRE: { libelle: 'Terminée', couleur: C.gris, fond: C.doux },
  ANNULE: { libelle: 'Annulée', couleur: C.rouge, fond: C.rougeFond },
  EN_ATTENTE_PAIEMENT: { libelle: 'En attente de paiement', couleur: '#6B4E00', fond: '#FFF4D6' },
};

/** Contrat et attestation (maquette V3 Attestation). « nouveau » : on arrive du paiement. */
export default function DetailContrat() {
  const { id, nouveau } = useLocalSearchParams<{ id: string; nouveau?: string }>();
  const api = useApiComplete();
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
  if (!contrat) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement du contrat" />;

  const statut = STATUTS[contrat.statut];
  const garanties = contrat.lignes.filter((l) => l.statut === 'ACCORDEE');
  const telecharger = async (partager: boolean) => {
    setErreur(null);
    setTelechargement(true);
    const ok = await ouvrirAttestation(api, contrat, partager);
    setTelechargement(false);
    if (!ok) setErreur("L'attestation n'a pas pu être téléchargée. Vérifiez votre connexion et réessayez.");
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre={nouveau ? 'Paiement reçu' : 'Mon contrat'} surRetour={() => (nouveau ? accueil() : retour())} surAccueil={accueil} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        {nouveau && (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <View style={s.succes}><Icone nom="bouclier" taille={44} couleur={C.blanc} epaisseur={2} /></View>
            <Texte accessibilityRole="header" style={{ fontSize: 26, fontFamily: F.tresGras, color: C.bleu }}>Vous êtes assuré</Texte>
            <Texte style={{ fontSize: 14, color: C.gris }}>{`Paiement reçu · ${formaterMontant(contrat.totalPaye)} F`}</Texte>
          </View>
        )}
        <View testID="attestation" style={s.carte}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: '#C9CEF2', letterSpacing: 1 }}>ATTESTATION D'ASSURANCE</Texte>
            <View style={[s.badge, { backgroundColor: statut.fond }]}><Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: statut.couleur }}>{statut.libelle}</Texte></View>
          </View>
          <Info libelle="Véhicule" valeur={contrat.vehicule.immatriculation} grand />
          <Info libelle="Assureur" valeur={contrat.compagnie.nom} />
          <Info libelle="Valable" valeur={`${dateCourte(contrat.dateDebut)} → ${dateCourte(contrat.dateFin)}`} />
          <Texte testID="numero-contrat" style={{ fontSize: 12, color: '#C9CEF2' }}>{`N° ${contrat.numero} · à présenter lors d'un contrôle`}</Texte>
        </View>
        {contrat.statut === 'ACTIF' && <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu }}>{echeance(contrat, aujourdhui())}</Texte>}
        <View style={{ gap: 8 }}>
          {garanties.map((l) => (
            <View key={l.garantie.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icone nom="coche" taille={18} couleur={C.vert} epaisseur={2.6} />
              <Texte style={{ fontSize: 15, fontFamily: F.demi }}>{l.garantie.libelle}</Texte>
            </View>
          ))}
        </View>
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
      </ScrollView>
      <Pied>
        {contrat.attestationDisponible && (
          <BoutonPrincipal testID="telecharger" libelle={telechargement ? 'Un instant…' : "Télécharger l'attestation"} icone="fleche" desactive={telechargement} surAppui={() => telecharger(false)} />
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {contrat.attestationDisponible && (
            <View style={{ flex: 1 }}><BoutonSecondaire testID="partager" libelle="Partager" icone="contrats" surAppui={() => telecharger(true)} /></View>
          )}
          <View style={{ flex: 1 }}>
            {nouveau
              ? <BoutonSecondaire testID="retour-accueil" libelle="Accueil" icone="maison" surAppui={accueil} />
              : <BoutonSecondaire testID="mes-contrats" libelle="Mes contrats" icone="contrats" surAppui={() => (router.canGoBack() ? router.back() : router.replace('/contrats'))} />}
          </View>
        </View>
      </Pied>
    </View>
  );
}

function Info({ libelle, valeur, grand }: { libelle: string; valeur: string; grand?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <Texte style={{ fontSize: 12, color: '#C9CEF2' }}>{libelle}</Texte>
      <Texte style={{ fontSize: grand ? 24 : 16, fontFamily: F.tresGras, color: C.blanc }}>{valeur}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  succes: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.vert, alignItems: 'center', justifyContent: 'center' },
  carte: { padding: 20, borderRadius: 22, backgroundColor: C.bleu, gap: 12 },
  badge: { paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' },
});
