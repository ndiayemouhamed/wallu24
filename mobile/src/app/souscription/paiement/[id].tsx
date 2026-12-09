import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, type Devis, type MoyenPaiement, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { useSession } from '../../../session/ContexteSession';
import { retour } from '../../../session/navigation';
import { formaterNumero, versE164 } from '../../../session/telephone';
import { libelleDuree } from '../../../simulation/offres';
import { formaterMontant } from '../../../simulation/regles';
import { MOYENS, nomFormule, nouvelleCle } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Icone } from '../../../ui/Icone';
import { BoutonPrincipal, MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, ECHELLE_MAX, F } from '../../../ui/theme';
import { CocheRonde, nomCourt, V3 } from '../../../ui/v3';
import { useJournal } from '../../../suivi/ContexteJournal';

/** « 77 412 08 15 » à partir de « +221774120815 ». */
function numeroLocal(e164: string | undefined): string {
  return e164?.startsWith('+221') ? formaterNumero(e164.slice(4)) : '';
}

/** Qui paie, et comment (maquette V3 « qui paie, et comment ») : feuille posée sur le devis. */
export default function PaiementDevis() {
  // moyen : « Renvoyer la demande » depuis l'attente, le même moyen est déjà choisi.
  const { id, moyen: moyenDemande } = useLocalSearchParams<{ id: string; moyen?: string }>();
  const api = useApi();
  const noter = useJournal();
  const { etat } = useSession();
  const marges = useSafeAreaInsets();
  const [devis, setDevis] = useState<Devis | null>(null);
  const [moyen, setMoyen] = useState<MoyenPaiement | null>(() => MOYENS.find((m) => m.code === moyenDemande)?.code ?? null);
  const [numero, setNumero] = useState(numeroLocal(etat.statut === 'connecte' ? etat.moi.telephone : undefined));
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Moyens autorisés dans le back office (BO-T6) ; en cas d'échec de lecture, tous (le serveur reste juge).
  const [autorises, setAutorises] = useState<MoyenPaiement[] | null>(null);
  // Une clé par paiement tenté : deux appuis rapides ne créent qu'un paiement.
  const cle = useRef(nouvelleCle());

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/souscriptions/devis/{id}', { params: { path: { id } } }));
    if (r.ok) setDevis(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setErreur(r.panne.probleme.detail ?? 'Devis introuvable.');
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);
  const chargerMoyens = useCallback(async () => {
    const r = await appeler(() => api.GET('/moyens-paiement'));
    setAutorises(r.ok ? r.donnees : MOYENS.map((m) => m.code));
  }, [api]);
  useEffect(() => { chargerMoyens(); }, [chargerMoyens]);
  const proposes = MOYENS.filter((m) => !autorises || autorises.includes(m.code));
  // La session peut s'ouvrir après l'affichage : on propose alors le numéro du compte.
  const numeroCompte = etat.statut === 'connecte' ? etat.moi.telephone : undefined;
  useEffect(() => { if (numeroCompte) setNumero((n) => n || numeroLocal(numeroCompte)); }, [numeroCompte]);

  const telephone = moyen && moyen !== 'CARTE' ? versE164(numero) : null;
  const pret = !!moyen && (moyen === 'CARTE' || !!telephone);

  const payer = async () => {
    if (!moyen) return;
    setEnvoi(true);
    setErreur(null);
    const r = await appeler(() => api.POST('/souscriptions/devis/{id}/paiements', {
      params: { path: { id }, header: { 'Idempotency-Key': cle.current } },
      body: telephone ? { moyen, telephonePaiement: telephone } : { moyen },
    }));
    setEnvoi(false);
    if (r.ok) {
      noter('paiement_lance', { moyen });
      if (r.donnees.urlPaiement && typeof window !== 'undefined' && moyen === 'CARTE') window.open?.(r.donnees.urlPaiement, '_blank');
      router.replace(`/souscription/attente/${r.donnees.id}`);
      return;
    }
    cle.current = nouvelleCle();
    if (r.panne.type !== 'saisie') { setPanne(r.panne); return; }
    const p = r.panne.probleme;
    if (p.code === 'PIECE_MANQUANTE') router.replace(`/souscription/pieces/${id}`);
    else if (p.code === 'DEVIS_EXPIRE') setErreur(p.detail ?? 'Ce devis a expiré : revenez en arrière pour recalculer le prix.');
    else if (p.code === 'VEHICULE_DEJA_ASSURE') setErreur('Ce véhicule est déjà assuré sur cette période.');
    else if (p.code === 'MOYEN_PAIEMENT_NON_AUTORISE') {
      setMoyen(null);
      setErreur("Ce moyen de paiement n'est plus proposé : choisissez-en un autre.");
      chargerMoyens();
    } else if (p.code === 'PAIEMENT_DEJA_CONFIRME') setErreur('Ce devis est déjà payé : retrouvez votre attestation dans « Mes contrats ».');
    else setErreur(p.detail ?? 'Une réponse est à vérifier.');
  };

  if (panne) return <EcranPanne panne={panne} surReessayer={() => { setPanne(null); if (devis) payer(); else charger(); }} surRevenir={retour} />;
  if (!devis) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement" />;

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Fermer le paiement" onPress={retour} style={{ height: 70 + marges.top, backgroundColor: 'rgba(14,21,82,0.55)' }} />
      <ScrollView style={s.feuille} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(marges.bottom, 16) + 8, gap: 14 }}>
        <View style={s.poignee} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={s.carreMontant}><Icone nom="billet" taille={26} couleur={C.bleu} epaisseur={2} /></View>
          <View style={{ flex: 1 }}>
            <Texte testID="montant" accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>{`${formaterMontant(devis.totalAPayer)} F`}</Texte>
            <Texte style={{ fontSize: 13, color: C.gris }}>{`${nomCourt(devis.compagnie.nom)} · ${nomFormule(devis.lignes.map((l) => l.garantie.code))} · ${libelleDuree(devis.dureeMois, devis.dureeJours)}`}</Texte>
          </View>
        </View>

        <Texte accessibilityRole="header" style={{ fontSize: 16, fontFamily: F.tresGras, marginTop: 4 }}>Qui paie ?</Texte>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
          <View accessibilityRole="radio" accessibilityState={{ checked: true }} style={[s.qui, s.choisi]}>
            <CocheRonde />
            <View style={[s.rond, { backgroundColor: C.bleu }]}><Icone nom="personne" taille={30} couleur={C.blanc} epaisseur={1.9} /></View>
            <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>Je paie</Texte>
            <Texte style={{ fontSize: 12, color: C.gris }}>Avec mon téléphone</Texte>
          </View>
          <View accessibilityRole="radio" accessibilityState={{ checked: false, disabled: true }} accessibilityLabel="Un proche paie, bientôt disponible" style={[s.qui, { opacity: 0.55 }]}>
            <View style={[s.rond, { backgroundColor: C.lavande }]}><Icone nom="groupe" taille={30} couleur={C.bleu} epaisseur={1.9} /></View>
            <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>Un proche paie</Texte>
            <Texte style={{ fontSize: 12, color: C.gris }}>Bientôt</Texte>
          </View>
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel="Moyen de paiement" style={s.grille}>
          {proposes.map((m) => {
            const choisi = moyen === m.code;
            return (
              <Pressable key={m.code} testID={`moyen-${m.code}`} accessibilityRole="radio" accessibilityState={{ checked: choisi }} accessibilityLabel={m.nom}
                onPress={() => { setMoyen(m.code); setErreur(null); }} style={[s.moyen, choisi && s.choisi]}>
                {choisi && <CocheRonde taille={20} />}
                <View style={[s.logo, { backgroundColor: m.fond }]}>
                  <Texte style={{ fontSize: m.logo.length > 10 ? 8 : 10, fontFamily: F.tresGras, color: m.couleur, textAlign: 'center', lineHeight: 11 }}>{m.logo}</Texte>
                </View>
                <Texte style={{ fontSize: 13, fontFamily: F.gras }}>{m.nom}</Texte>
              </Pressable>
            );
          })}
        </View>

        {moyen === 'CARTE' ? (
          <Texte style={{ fontSize: 13, lineHeight: 18, color: C.gris }}>Vous saisirez votre carte sur la page sécurisée du prestataire.</Texte>
        ) : (
          <View style={[s.champ, !!numero && !!moyen && !telephone && s.champErreur]}>
            <Icone nom="mobile" taille={24} couleur={C.bleu} epaisseur={2} />
            <Texte style={{ fontSize: 18, fontFamily: F.tresGras }}>+221</Texte>
            <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="numero-paiement" accessibilityLabel="Mon numéro" inputMode="tel" keyboardType="phone-pad"
              value={numero} onChangeText={(t) => setNumero(formaterNumero(t))} placeholder="77 412 08 15" placeholderTextColor="#9A9DA6" style={s.saisie} />
          </View>
        )}
        {!!numero && !!moyen && moyen !== 'CARTE' && !telephone && <MessageErreur>Numéro sénégalais à 9 chiffres (77, 78, 76, 70, 75 ou 33).</MessageErreur>}
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        <BoutonPrincipal testID="confirmer-paiement" libelle={envoi ? 'Un instant…' : 'Payer'} icone="coche" desactive={!pret || envoi} surAppui={payer} />
        <Pressable accessibilityRole="button" onPress={retour} style={s.annuler}>
          <Icone nom="fermer" taille={18} couleur={C.bleu} epaisseur={2.4} />
          <Texte style={{ fontSize: 15, fontFamily: F.gras, color: C.bleu }}>Annuler</Texte>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  feuille: { flex: 1, marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: C.blanc },
  poignee: { alignSelf: 'center', width: 44, height: 5, borderRadius: 999, backgroundColor: '#D5D7DE' },
  carreMontant: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  qui: { flex: 1, minHeight: 120, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 8 },
  choisi: { borderWidth: 3, borderColor: C.bleu, backgroundColor: C.lavande },
  rond: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moyen: { width: '48%', flexGrow: 1, minHeight: 92, borderRadius: 16, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', gap: 6 },
  logo: { width: 64, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingHorizontal: 16, borderRadius: 16, backgroundColor: V3.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  saisie: { flex: 1, fontSize: 18, fontFamily: F.tresGras, color: C.encre, paddingVertical: 12, minWidth: 0 },
  annuler: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
