import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { CADRE, EcranCompte, Heros } from '../../compte/composants';
import { messagePanne } from '../../compte/outils';
import { desactiverBiometrie } from '../../session/biometrie';
import { useSession } from '../../session/ContexteSession';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { Icone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

const PERTES = ['vos simulations et devis enregistrés', 'vos véhicules enregistrés', 'vos codes promo et votre code de parrainage', "l'accès à vos contrats et attestations dans l'application"];

/**
 * Supprimer le compte : ce qui est perdu, case « je comprends », puis le code secret (POST /me/suppression).
 * Les contrats sont archivés côté serveur : l'assureur et Walloo24 les gardent.
 */
export default function Supprimer() {
  const api = useApi();
  const { deconnecter } = useSession();
  const [compris, setCompris] = useState(false);
  const [etape, setEtape] = useState<'explication' | 'code'>('explication');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const supprimer = async (pin: string) => {
    setEnvoi(true);
    const r = await appeler(() => api.POST('/me/suppression', { body: { pin } }));
    if (r.ok) {
      await desactiverBiometrie();
      await deconnecter();
      router.dismissTo('/');
      return;
    }
    setEnvoi(false);
    setCode('');
    setErreur(messagePanne(r.panne));
  };
  const taper = (c: string) => {
    if (envoi || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length === 6) supprimer(suite);
  };

  if (etape === 'code') {
    return (
      <EcranCompte titre="Supprimer mon compte">
        <View style={{ alignItems: 'center', gap: 14 }}>
          <Texte testID="titre-code" accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>Tapez votre code secret pour confirmer</Texte>
          <CasesCode valeur={code} masque erreur={!!erreur} />
          {envoi ? <ActivityIndicator color={V3.bleu} accessibilityLabel="Suppression en cours" /> : erreur && <MessageErreur>{erreur}</MessageErreur>}
        </View>
        <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="garder" libelle="Garder mon compte" ton="gris" surAppui={() => router.back()} /></View>
      </EcranCompte>
    );
  }

  return (
    <EcranCompte titre="Supprimer mon compte" pied={
      <>
        <Pressable testID="supprimer" accessibilityRole="button" accessibilityState={{ disabled: !compris }} disabled={!compris} onPress={() => setEtape('code')}
          style={({ pressed }) => [s.rouge, !compris && { backgroundColor: '#E3E4E8' }, pressed && { opacity: 0.85 }]}>
          <Icone nom="poubelle" taille={20} couleur={compris ? C.blanc : '#6B6E75'} epaisseur={2} />
          <Texte numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1, fontSize: 14, fontFamily: F.tresGras, color: compris ? C.blanc : '#6B6E75' }}>SUPPRIMER MON COMPTE</Texte>
        </Pressable>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="garder" libelle="Garder mon compte" ton="gris" surAppui={() => router.back()} /></View>
      </>
    }>
      <Heros icone="poubelle" teinte="rouge" titre="Supprimer votre compte ?" texte="C'est définitif. Vous perdez :" />
      <View style={s.liste}>
        {PERTES.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icone nom="fermer" taille={18} couleur="#B02E2E" epaisseur={2.4} />
            <Texte style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{p}</Texte>
          </View>
        ))}
      </View>
      <View style={s.info}>
        <Icone nom="info" taille={20} couleur={V3.bleu} epaisseur={2} />
        <Texte style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>Vos contrats en cours restent valables : ils sont archivés chez l'assureur. Votre numéro pourra servir à créer un nouveau compte.</Texte>
      </View>
      <Pressable testID="case-compris" accessibilityRole="checkbox" accessibilityState={{ checked: compris }} onPress={() => setCompris(!compris)} style={s.case}>
        <View style={[s.carre, compris && { backgroundColor: '#B02E2E', borderColor: '#B02E2E' }]}>
          {compris && <Icone nom="coche" taille={16} couleur={C.blanc} epaisseur={3} />}
        </View>
        <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.demi }}>Je comprends que c'est définitif</Texte>
      </Pressable>
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  liste: { gap: 10, padding: 14, borderWidth: 1, borderColor: CADRE, borderRadius: 18 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: V3.doux },
  case: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  carre: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#8A8E9C', alignItems: 'center', justifyContent: 'center' },
  rouge: { height: 54, borderRadius: 999, backgroundColor: '#B02E2E', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
});
