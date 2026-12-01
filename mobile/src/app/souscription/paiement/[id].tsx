import { accueil, retour } from '../../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { appeler, type Devis, type MoyenPaiement, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { useSession } from '../../../session/ContexteSession';
import { formaterNumero, versE164 } from '../../../session/telephone';
import { formaterMontant } from '../../../simulation/regles';
import { MOYENS, nouvelleCle } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { BoutonPrincipal, EnteteSimple, MessageErreur, Pied, Texte } from '../../../ui/composants';
import { Champ, Chargement, stylesSaisie } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';

/** « 77 412 08 15 » à partir de « +221774120815 ». */
function numeroLocal(e164: string | undefined): string {
  return e164?.startsWith('+221') ? formaterNumero(e164.slice(4)) : '';
}

/** Paiement (maquette V3 Paiement, « Je paie ») : moyen, numéro, puis « Payer ». */
export default function PaiementDevis() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const { etat } = useSession();
  const [devis, setDevis] = useState<Devis | null>(null);
  const [moyen, setMoyen] = useState<MoyenPaiement | null>(null);
  const [numero, setNumero] = useState(numeroLocal(etat.statut === 'connecte' ? etat.moi.telephone : undefined));
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Une clé par paiement tenté : deux appuis rapides ne créent qu'un paiement.
  const cle = useRef(nouvelleCle());

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/souscriptions/devis/{id}', { params: { path: { id } } }));
    if (r.ok) setDevis(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setErreur(r.panne.probleme.detail ?? 'Devis introuvable.');
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);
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
      if (r.donnees.urlPaiement && typeof window !== 'undefined' && moyen === 'CARTE') window.open?.(r.donnees.urlPaiement, '_blank');
      router.replace(`/souscription/attente/${r.donnees.id}`);
      return;
    }
    cle.current = nouvelleCle();
    if (r.panne.type !== 'saisie') { setPanne(r.panne); return; }
    const p = r.panne.probleme;
    if (p.code === 'PIECE_MANQUANTE') router.replace(`/souscription/pieces/${id}`);
    else if (p.code === 'DEVIS_EXPIRE') setErreur('Ce devis a expiré : revenez en arrière pour recalculer le prix.');
    else if (p.code === 'VEHICULE_DEJA_ASSURE') setErreur('Ce véhicule est déjà assuré sur cette période.');
    else if (p.code === 'PAIEMENT_DEJA_CONFIRME') setErreur('Ce devis est déjà payé : retrouvez votre attestation dans « Mes contrats ».');
    else setErreur(p.detail ?? 'Une réponse est à vérifier.');
  };

  if (panne) return <EcranPanne panne={panne} surReessayer={() => { setPanne(null); if (devis) payer(); else charger(); }} surRevenir={retour} />;
  if (!devis) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement" />;

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Paiement · étape 2 sur 2" surRetour={retour} surAccueil={accueil} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <View style={s.montant}>
          <Texte testID="montant" style={{ fontSize: 34, fontFamily: F.tresGras, color: C.blanc }}>{`${formaterMontant(devis.totalAPayer)} F`}</Texte>
          <Texte style={{ fontSize: 13, fontFamily: F.demi, color: '#C9CEF2' }}>{`${devis.compagnie.nom} · ${devis.dureeMois} mois`}</Texte>
        </View>
        <Texte accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: C.bleu }}>Comment payez-vous ?</Texte>
        <View accessibilityRole="radiogroup" style={s.grille}>
          {MOYENS.map((m) => {
            const choisi = moyen === m.code;
            return (
              <Pressable key={m.code} testID={`moyen-${m.code}`} accessibilityRole="radio" accessibilityState={{ checked: choisi }} accessibilityLabel={m.nom}
                onPress={() => { setMoyen(m.code); setErreur(null); }} style={[s.moyen, choisi && s.moyenChoisi]}>
                <View style={[s.pastille, { backgroundColor: m.fond }]}><Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: m.couleur }}>{m.nom.toUpperCase()}</Texte></View>
                <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{m.nom}</Texte>
              </Pressable>
            );
          })}
        </View>
        {moyen && moyen !== 'CARTE' && (
          <Champ libelle="Numéro du compte qui paie" erreur={numero && !telephone ? 'Numéro sénégalais à 9 chiffres (77, 78, 76, 70, 75 ou 33).' : null}>
            <Texte style={{ fontFamily: F.gras, fontSize: 18, color: C.gris }}>+221</Texte>
            <TextInput testID="numero-paiement" accessibilityLabel="Numéro de téléphone qui paie" inputMode="tel" keyboardType="phone-pad"
              value={numero} onChangeText={(t) => setNumero(formaterNumero(t))} placeholder="77 412 08 15" placeholderTextColor="#9A9DA6" style={stylesSaisie.saisie} />
          </Champ>
        )}
        {moyen === 'CARTE' && <Texte style={{ fontSize: 13, lineHeight: 18, color: C.gris }}>Vous saisirez votre carte sur la page sécurisée du prestataire.</Texte>}
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
      </ScrollView>
      <Pied>
        <BoutonPrincipal testID="confirmer-paiement" libelle={envoi ? 'Un instant…' : `Payer ${formaterMontant(devis.totalAPayer)} F`} icone="coche" desactive={!pret || envoi} surAppui={payer} />
      </Pied>
    </View>
  );
}

const s = StyleSheet.create({
  montant: { padding: 18, borderRadius: 20, backgroundColor: C.bleu, gap: 4 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moyen: { width: '47%', flexGrow: 1, minHeight: 84, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', gap: 8 },
  moyenChoisi: { borderWidth: 3, borderColor: C.bleu, backgroundColor: C.lavande },
  pastille: { paddingHorizontal: 10, height: 24, borderRadius: 8, justifyContent: 'center' },
});
