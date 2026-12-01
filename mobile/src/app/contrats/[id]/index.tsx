import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { appeler, type Compagnie, type Contrat, type Panne } from '../../../api/client';
import { useApiComplete } from '../../../api/ContexteApi';
import { accueil, retour } from '../../../session/navigation';
import { aujourdhui, dateCourte } from '../../../simulation/offres';
import { formaterMontant } from '../../../simulation/regles';
import { contratsDeclarables } from '../../../sinistres/outils';
import { bientotFini, echeance, nomFormule, nomMoyen, ouvrirDocument, partEcoulee } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone, type NomIcone } from '../../../ui/Icone';
import { MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';
import { Badge, CarreIcone, CarreVoiture, EcranCarte, LogoCompagnie, nomCourt, Periode, Plaque, Protections, V3 } from '../../../ui/v3';

/** Mon contrat (maquette V3 « Mon contrat ») : résumé, protections, documents, historique, contacts. */
export default function DetailContrat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const apiComplete = useApiComplete();
  const api = apiComplete.client;
  const [telechargement, setTelechargement] = useState(false);
  const [erreurDocument, setErreurDocument] = useState<string | null>(null);
  const [contrat, setContrat] = useState<Contrat | null>(null);
  const [compagnie, setCompagnie] = useState<Compagnie | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/contrats/{id}', { params: { path: { id } } }));
    if (r.ok) setContrat(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setErreur(r.panne.probleme.detail ?? 'Contrat introuvable.');
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    if (!contrat) return;
    appeler(() => api.GET('/compagnies')).then((r) => { if (r.ok) setCompagnie(r.donnees.find((x) => x.code === contrat.compagnie.code) ?? null); });
  }, [api, contrat]);

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!contrat) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement du contrat" />;

  const jour = aujourdhui();
  const fin = bientotFini(contrat, jour);
  const garanties = contrat.lignes.filter((l) => l.statut === 'ACCORDEE');
  const nom = nomCourt(contrat.compagnie.nom);
  const paiement = contrat.paiement;
  const declarable = contratsDeclarables([contrat], jour).length > 0;
  const telechargerNote = async () => {
    if (telechargement) return;
    setErreurDocument(null);
    setTelechargement(true);
    const ok = await ouvrirDocument(apiComplete, contrat, 'note-operation', false);
    setTelechargement(false);
    if (!ok) setErreurDocument("La note d'opération n'a pas pu être téléchargée. Vérifiez votre connexion et réessayez.");
  };

  return (
    <EcranCarte titre="Mon contrat" surRetour={retour} surFermer={accueil}>
      <View style={s.resume}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <LogoCompagnie code={contrat.compagnie.code} largeur={60} hauteur={46} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 17, fontFamily: F.tresGras }}>{`${nom} ${nomFormule(garanties.map((l) => l.garantie.code))}`}</Texte>
            <Texte testID="numero-contrat" style={{ fontSize: 11, color: C.gris }}>{contrat.numero}</Texte>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <CarreVoiture taille={40} />
          <Plaque numero={contrat.vehicule.immatriculation} grand />
        </View>
        <Periode debut={dateCourte(contrat.dateDebut)} fin={dateCourte(contrat.dateFin)} part={partEcoulee(contrat, jour)} couleur={fin ? V3.brun : V3.bleu} />
        <Badge libelle={echeance(contrat, jour)} fond={C.blanc} couleur={fin ? V3.brun : V3.bleu} />
      </View>

      <Texte accessibilityRole="header" style={s.titre}>Vous êtes protégé contre</Texte>
      <Protections lignes={garanties} montants />

      <Texte accessibilityRole="header" style={s.titre}>Documents</Texte>
      {contrat.attestationDisponible ? (
        <>
          <LigneDocument testID="document-attestation" icone="qr" titre="Attestation" detail="À montrer en cas de contrôle" surAppui={() => router.push(`/contrats/${contrat.id}/attestation`)} />
          <LigneDocument testID="document-note-operation" icone="document" titre="Note d'opération"
            detail={telechargement ? 'Un instant…' : `Récapitulatif · PDF · ${nom}`} surAppui={telechargerNote} />
        </>
      ) : (
        <Texte style={{ fontSize: 13, color: C.gris }}>L'attestation sera disponible quand le contrat sera payé.</Texte>
      )}
      {erreurDocument && <MessageErreur>{erreurDocument}</MessageErreur>}
      {paiement && (
        <LigneDocument icone="billet" titre="Reçu de paiement" detail={`${formaterMontant(contrat.totalPaye)} F · ${nomMoyen(paiement.moyen)} · ${dateCourte(paiement.payeLe.slice(0, 10))}`} />
      )}

      <Texte accessibilityRole="header" style={s.titre}>Historique</Texte>
      <View>
        {paiement && <Etape icone="coche" fond={C.vert} titre={`Payé par ${nomMoyen(paiement.moyen)}`} detail={`${dateCourte(paiement.payeLe.slice(0, 10))} · ${formaterMontant(contrat.totalPaye)} F`} />}
        <Etape icone="papiers" titre="Papiers envoyés" detail="Carte grise et pièce d'identité" />
        <Etape icone="bouclierVide" titre="Contrat créé" detail="Souscrit dans l'application" dernier />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {compagnie?.telephone ? (
          <Pressable accessibilityRole="button" onPress={() => Linking.openURL(`tel:${compagnie.telephone}`)} style={s.tuile}>
            <Icone nom="combine" taille={26} couleur={V3.bleu} epaisseur={2} />
            <Texte style={{ fontSize: 13, fontFamily: F.tresGras }}>{`Appeler ${nom}`}</Texte>
          </Pressable>
        ) : <View style={{ flex: 1 }} />}
        {declarable ? (
          <Pressable testID="declarer-sinistre" accessibilityRole="button" onPress={() => router.push({ pathname: '/sinistres/declarer', params: { contrat: contrat.id } })}
            style={[s.tuile, s.tuileSinistre]}>
            <Icone nom="attention" taille={26} couleur={C.blanc} epaisseur={2} />
            <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: C.blanc }}>Déclarer un sinistre</Texte>
          </Pressable>
        ) : <View style={{ flex: 1 }} />}
      </View>
    </EcranCarte>
  );
}

function LigneDocument({ icone, titre, detail, surAppui, testID }: { icone: NomIcone; titre: string; detail: string; surAppui?: () => void; testID?: string }) {
  const contenu = (
    <>
      <CarreIcone icone={icone} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{titre}</Texte>
        <Texte style={{ fontSize: 12, color: C.gris }}>{detail}</Texte>
      </View>
      {surAppui && <Icone nom="telecharger" taille={22} couleur={V3.bleu} epaisseur={2} />}
    </>
  );
  return surAppui
    ? <Pressable testID={testID} accessibilityRole="button" onPress={surAppui} style={s.document}>{contenu}</Pressable>
    : <View style={s.document}>{contenu}</View>;
}

function Etape({ icone, titre, detail, fond = V3.bleu, dernier }: { icone: NomIcone; titre: string; detail: string; fond?: string; dernier?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingBottom: 14 }}>
      {!dernier && <View style={s.fil} />}
      <CarreIcone icone={icone} fond={fond} couleur={C.blanc} rond />
      <View style={{ flex: 1, gap: 2, paddingTop: 2 }}>
        <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{titre}</Texte>
        <Texte style={{ fontSize: 12, color: C.gris }}>{detail}</Texte>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  resume: { gap: 12, padding: 16, borderRadius: 20, backgroundColor: V3.lavande },
  titre: { marginTop: 4, fontSize: 15, fontFamily: F.tresGras, color: V3.bleu },
  document: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.ligne, paddingVertical: 6 },
  fil: { position: 'absolute', left: 19, top: 42, bottom: -6, width: 2, backgroundColor: C.ligne },
  tuile: { flex: 1, minHeight: 84, borderRadius: 16, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  tuileSinistre: { borderWidth: 0, backgroundColor: C.orange },
});
