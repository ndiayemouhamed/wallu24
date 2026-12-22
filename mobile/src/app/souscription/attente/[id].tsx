import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, type Paiement, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { lienWhatsapp } from '../../../compte/outils';
import { accueil, retour } from '../../../session/navigation';
import { formaterNumero } from '../../../session/telephone';
import { formaterMontant } from '../../../simulation/regles';
import { AIDE_PAIEMENT_MS, ATTENTE_PAIEMENT_MS, minutesSecondes, MOYENS } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone, type NomIcone } from '../../../ui/Icone';
import { BoutonPrincipal, BoutonSecondaire, MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';
import { V3 } from '../../../ui/v3';
import { useJournal } from '../../../suivi/ContexteJournal';

const RELECTURE_MS = 3000;

/** Attente de la confirmation (maquette V3 « attente illustrée »). En démonstration, le client choisit l'issue (P29). */
export default function AttentePaiement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const noter = useJournal();
  const marges = useSafeAreaInsets();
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
    if (paiement?.statut === 'CONFIRME' && paiement.contratId) {
      noter('paiement_reussi', { moyen: paiement.moyen });
      router.replace({ pathname: '/contrats/[id]/attestation', params: { id: paiement.contratId, nouveau: '1' } });
    }
    if (paiement?.statut === 'ECHOUE' || paiement?.statut === 'EXPIRE') noter('paiement_echoue', { moyen: paiement.moyen, statut: paiement.statut });
  }, [paiement]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // Même moyen, même numéro : une nouvelle demande part (le client n'a rien reçu ou l'a fermée).
  const renvoyer = () => router.replace({ pathname: '/souscription/paiement/[id]', params: { id: paiement.devisId, moyen: paiement.moyen } });
  // Service client : WhatsApp prérempli avec le paiement en cours, sinon l'écran Service client (appel, rappel).
  const contacter = async () => {
    const r = await appeler(() => api.GET('/assistance'));
    const wa = r.ok ? r.donnees.whatsapp : null;
    if (!wa) { router.push('/compte/service-client'); return; }
    const message = `Bonjour Walloo24, mon paiement ${m.nom} de ${formaterMontant(paiement.montant)} F n'aboutit pas (réf. ${paiement.id}).`;
    await Linking.openURL(lienWhatsapp(wa, message)).catch(() => router.push('/compte/service-client'));
  };
  const aide = maintenant - Date.parse(paiement.creeLe) >= AIDE_PAIEMENT_MS;
  const echec = paiement.statut === 'ECHOUE' || paiement.statut === 'EXPIRE' || (paiement.statut === 'EN_ATTENTE_CONFIRMATION' && reste <= 0);
  const refuse = paiement.statut === 'ECHOUE';
  const numero = paiement.telephonePaiement?.startsWith('+221') ? ` · ${formaterNumero(paiement.telephonePaiement.slice(4))}` : '';

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <ScrollView contentContainerStyle={[s.contenu, { paddingTop: marges.top + 12, paddingBottom: Math.max(marges.bottom, 16) + 8 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Pressable testID="accueil" accessibilityRole="button" accessibilityLabel="Retour à l'accueil" onPress={accueil} style={s.fermer}>
            <Icone nom="maison" taille={24} couleur={C.bleu} epaisseur={2.1} />
          </Pressable>
        </View>
        <View style={{ alignItems: 'center', gap: 14 }}>
          {echec ? (
            <View style={[s.illu, { backgroundColor: C.rougeFond }]}><Icone nom="alerte" taille={60} couleur={C.rouge} epaisseur={1.8} /></View>
          ) : (
            <View style={[s.illu, { backgroundColor: '#E6F8FE' }]}>
              <Icone nom="mobile" taille={64} couleur="#003D57" epaisseur={1.7} />
              <View style={[s.marque, { backgroundColor: m.fond }]}>
                <Texte style={{ fontSize: m.logo.length > 5 ? 7 : 10, fontFamily: F.tresGras, color: m.couleur, textAlign: 'center' }}>{m.logo}</Texte>
              </View>
            </View>
          )}
          <Texte accessibilityRole="header" style={s.titre}>
            {echec ? (refuse ? 'Paiement refusé' : 'Paiement non validé à temps') : paiement.moyen === 'CARTE' ? 'Payez sur la page sécurisée' : `Validez dans ${m.application}`}
          </Texte>
          <Texte style={{ fontSize: 16, color: C.gris, textAlign: 'center' }}>
            {echec
              ? (refuse ? "Rien n'a été débité. Vérifiez votre solde ou choisissez un autre moyen."
                : "Le délai de 15 minutes est passé. Si vous avez validé entre-temps, votre contrat s'activera tout seul ; sinon, payez à nouveau.")
              : `${formaterMontant(paiement.montant)} F${numero}`}
          </Texte>
        </View>

        {!echec && (
          <>
            <View style={s.etapes}>
              <Etape icone="mobile" fond={C.vert} libelle="Demande envoyée" />
              <Etape icone="horloge" fond={V3.bleu} libelle="Vous validez avec votre code" encours />
              <Etape icone="bouclier" fond={C.ligne} couleur={C.gris} libelle="Vous êtes assuré" attente />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icone nom="horloge" taille={20} couleur={V3.bleu} epaisseur={2} />
              <Texte testID="compte-a-rebours" accessibilityLabel={`Temps restant ${minutesSecondes(reste)}`} style={{ fontSize: 15, fontFamily: F.gras }}>{minutesSecondes(reste)}</Texte>
            </View>
            {panne?.type === 'reseau' && <MessageErreur>Pas de connexion : nous réessayons.</MessageErreur>}
            {aide && (
              <View testID="aide-paiement" accessibilityLiveRegion="polite" style={s.aide}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icone nom="question" taille={22} couleur={V3.bleu} epaisseur={2} />
                  <Texte accessibilityRole="header" style={{ flex: 1, minWidth: 0, fontSize: 15, fontFamily: F.tresGras, color: V3.bleu }}>
                    {paiement.moyen === 'CARTE' ? "La page de paiement ne s'est pas ouverte ?" : 'Pas reçu la demande ?'}
                  </Texte>
                </View>
                <Texte style={{ fontSize: 14, lineHeight: 20, color: C.encre }}>
                  {paiement.moyen === 'CARTE'
                    ? 'Rouvrez-la : votre paiement en cours y est toujours.'
                    : `Ouvrez ${m.application} : la demande vous y attend. Rien reçu ? Renvoyez-la.`}
                </Texte>
                {paiement.moyen === 'CARTE' && paiement.urlPaiement ? (
                  <BoutonSecondaire testID="rouvrir-page" libelle="Rouvrir la page" icone="fleche" surAppui={() => { void Linking.openURL(paiement.urlPaiement as string).catch(() => undefined); }} />
                ) : paiement.moyen !== 'CARTE' ? (
                  <BoutonSecondaire testID="renvoyer-demande" libelle="Renvoyer la demande" icone="recharger" surAppui={renvoyer} />
                ) : null}
                <Pressable testID="aide-service-client" accessibilityRole="button" onPress={contacter} style={s.lienAide}>
                  <Icone nom="message" taille={18} couleur={V3.bleu} epaisseur={2} />
                  <Texte style={{ flexShrink: 1, fontSize: 14, fontFamily: F.gras, color: V3.bleu, textAlign: 'center' }}>Écrire au service client</Texte>
                </Pressable>
              </View>
            )}
          </>
        )}

        <View style={{ marginTop: 'auto', gap: 10 }}>
          {echec ? (
            <>
              <BoutonPrincipal testID="payer-autrement" libelle="Payer à nouveau" icone="fleche" surAppui={autrement} />
              <BoutonSecondaire testID="retour-accueil" libelle="Retour à l'accueil" icone="maison" surAppui={accueil} />
            </>
          ) : (
            <>
              {paiement.simulateur && (
                <>
                  <Texte style={{ fontSize: 12, lineHeight: 17, color: V3.jauneTexte, textAlign: 'center' }}>Démonstration : aucun argent ne circule. Choisissez la réponse du prestataire.</Texte>
                  <Pressable testID="simuler-accepter" accessibilityRole="button" disabled={demo} onPress={() => simuler('accepter')}
                    style={[s.bouton, { backgroundColor: m.fond, borderWidth: m.fond === '#FFFFFF' ? 1 : 0, borderColor: C.ligne }]}>
                    <Icone nom="mobile" taille={24} couleur={m.couleur} epaisseur={2} />
                    <Texte style={{ fontSize: 17, fontFamily: F.tresGras, color: m.couleur }}>Paiement accepté</Texte>
                  </Pressable>
                  <Pressable testID="simuler-refuser" accessibilityRole="button" disabled={demo} onPress={() => simuler('refuser')} style={s.lien}>
                    <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.rouge }}>Simuler un refus</Texte>
                  </Pressable>
                </>
              )}
              <Pressable accessibilityRole="button" onPress={autrement} style={s.lien}>
                <Icone nom="retour" taille={20} couleur={V3.bleu} epaisseur={2.2} />
                <Texte style={{ fontSize: 15, fontFamily: F.gras, color: V3.bleu }}>Payer autrement</Texte>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Etape({ icone, fond, couleur = C.blanc, libelle, encours, attente }: { icone: NomIcone; fond: string; couleur?: string; libelle: string; encours?: boolean; attente?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: fond, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nom={icone} taille={24} couleur={couleur} epaisseur={2} />
      </View>
      <Texte style={{ fontSize: 15, fontFamily: encours ? F.tresGras : F.demi, color: attente ? C.gris : C.encre }}>{libelle}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { flexGrow: 1, paddingHorizontal: 24, gap: 22 },
  fermer: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  illu: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  marque: { position: 'absolute', right: 6, top: 10, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', padding: 2 },
  titre: { fontSize: 26, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  etapes: { gap: 14, padding: 18, borderRadius: 20, backgroundColor: V3.doux },
  aide: { gap: 10, padding: 16, borderRadius: 18, borderWidth: 1.5, borderColor: C.ligne },
  bouton: { height: 58, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  lienAide: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  lien: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
