import { accueil, retour } from '../../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { appeler, type Paiement, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { formaterNumero } from '../../../session/telephone';
import { formaterMontant } from '../../../simulation/regles';
import { ATTENTE_PAIEMENT_MS, minutesSecondes, MOYENS } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone } from '../../../ui/Icone';
import { BoutonPrincipal, BoutonSecondaire, EnteteSimple, MessageErreur, Pied, Texte } from '../../../ui/composants';
import { Chargement, Encart } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';

const RELECTURE_MS = 3000;

/** Attente de la confirmation (maquette V3 Attente). En démonstration, le client choisit l'issue (P29). */
export default function AttentePaiement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const [paiement, setPaiement] = useState<Paiement | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [demo, setDemo] = useState(false);

  const lire = useCallback(async () => {
    const r = await appeler(() => api.GET('/paiements/{id}', { params: { path: { id } } }));
    if (r.ok) { setPaiement(r.donnees); setPanne(null); } else if (r.panne.type !== 'saisie') setPanne(r.panne);
  }, [api, id]);

  useEffect(() => { lire(); }, [lire]);
  const enAttente = !paiement || paiement.statut === 'EN_ATTENTE_CONFIRMATION';
  useEffect(() => {
    if (!enAttente) return;
    const relecture = setInterval(lire, RELECTURE_MS);
    const horloge = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => { clearInterval(relecture); clearInterval(horloge); };
  }, [enAttente, lire]);
  useEffect(() => {
    if (paiement?.statut === 'CONFIRME' && paiement.contratId) router.replace({ pathname: '/contrats/[id]', params: { id: paiement.contratId, nouveau: '1' } });
  }, [paiement]);

  const simuler = async (issue: 'accepter' | 'refuser') => {
    setDemo(true);
    await appeler(() => api.POST('/simulateur/paiements/{id}/{issue}', { params: { path: { id, issue } } }));
    setDemo(false);
    lire();
  };

  if (panne && !paiement) return <EcranPanne panne={panne} surReessayer={lire} surRevenir={retour} />;
  if (!paiement) return <Chargement libelle="Lecture du paiement" />;

  const m = MOYENS.find((x) => x.code === paiement.moyen) ?? MOYENS[0];
  const reste = Date.parse(paiement.creeLe) + ATTENTE_PAIEMENT_MS - maintenant;
  const autrement = () => router.replace(`/souscription/paiement/${paiement.devisId}`);

  if (paiement.statut === 'ECHOUE' || paiement.statut === 'EXPIRE' || (paiement.statut === 'EN_ATTENTE_CONFIRMATION' && reste <= 0)) {
    const refuse = paiement.statut === 'ECHOUE';
    return (
      <View style={{ flex: 1, backgroundColor: C.blanc }}>
        <EnteteSimple titre="Paiement" surRetour={retour} surAccueil={accueil} />
        <View style={s.centre}>
          <View style={[s.illu, { backgroundColor: C.rougeFond }]}><Icone nom="alerte" taille={56} couleur={C.rouge} epaisseur={1.8} /></View>
          <Texte accessibilityRole="header" style={s.titre}>{refuse ? 'Paiement refusé' : 'Paiement non validé à temps'}</Texte>
          <Texte style={s.texte}>{refuse ? "Rien n'a été débité. Vérifiez votre solde ou choisissez un autre moyen." : "Le délai de 15 minutes est passé. Si vous avez validé entre-temps, votre contrat s'activera tout seul ; sinon, payez à nouveau."}</Texte>
        </View>
        <Pied>
          <BoutonPrincipal testID="payer-autrement" libelle="Payer à nouveau" icone="fleche" surAppui={autrement} />
          <BoutonSecondaire testID="retour-accueil" libelle="Retour à l'accueil" icone="maison" surAppui={accueil} />
        </Pied>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Paiement" surRetour={retour} surAccueil={accueil} />
      <View style={s.centre}>
        <View style={[s.pastille, { backgroundColor: m.fond }]}><Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: m.couleur }}>{m.nom.toUpperCase()}</Texte></View>
        <Texte accessibilityRole="header" style={s.titre}>{paiement.moyen === 'CARTE' ? 'Payez sur la page sécurisée' : `Validez dans ${m.application}`}</Texte>
        <Texte style={{ fontSize: 15, fontFamily: F.gras, color: C.gris }}>
          {`${formaterMontant(paiement.montant)} F${paiement.telephonePaiement?.startsWith('+221') ? ` · ${formaterNumero(paiement.telephonePaiement.slice(4))}` : ''}`}
        </Texte>
        <View style={s.etapes}>
          <Etape fait libelle="Demande envoyée" />
          <Etape libelle="Vous validez avec votre code" encours />
          <Etape libelle="Vous êtes assuré" />
        </View>
        <Texte testID="compte-a-rebours" accessibilityLabel={`Temps restant ${minutesSecondes(reste)}`} style={{ fontSize: 34, fontFamily: F.tresGras, color: C.bleu }}>{minutesSecondes(reste)}</Texte>
        {panne?.type === 'reseau' && <MessageErreur>Pas de connexion : nous réessayons.</MessageErreur>}
      </View>
      <Pied>
        {paiement.simulateur && (
          <Encart icone="exclamation" couleur="#6B4E00" fond="#FFF4D6">
            <Texte style={{ fontSize: 12, lineHeight: 17, color: '#6B4E00', marginBottom: 8 }}>Démonstration : aucun argent ne circule. Choisissez la réponse du prestataire.</Texte>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><BoutonPrincipal testID="simuler-accepter" libelle="Paiement accepté" desactive={demo} surAppui={() => simuler('accepter')} /></View>
              <View style={{ flex: 1 }}><BoutonSecondaire testID="simuler-refuser" libelle="Refusé" surAppui={() => simuler('refuser')} /></View>
            </View>
          </Encart>
        )}
        <BoutonSecondaire libelle="Payer autrement" icone="retour" surAppui={autrement} />
      </Pied>
    </View>
  );
}

function Etape({ libelle, fait, encours }: { libelle: string; fait?: boolean; encours?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={[s.puce, fait && { backgroundColor: C.vert }, encours && { backgroundColor: C.orange }]}>
        {fait && <Icone nom="coche" taille={14} couleur={C.blanc} epaisseur={3} />}
      </View>
      <Texte style={{ fontSize: 14, fontFamily: encours ? F.tresGras : F.demi, color: fait || encours ? C.encre : C.gris }}>{libelle}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  illu: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  pastille: { paddingHorizontal: 18, height: 44, borderRadius: 14, justifyContent: 'center' },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  texte: { fontSize: 15, lineHeight: 22, color: C.gris, textAlign: 'center', maxWidth: 320 },
  etapes: { alignSelf: 'stretch', gap: 12, padding: 16, borderRadius: 16, backgroundColor: C.doux },
  puce: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.ligne, alignItems: 'center', justifyContent: 'center' },
});
