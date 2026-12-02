import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { EcranCompte, Heros } from '../../compte/composants';
import { codeTropSimple, messagePanne } from '../../compte/outils';
import { activerBiometrie, biometrieActivee, desactiverBiometrie } from '../../session/biometrie';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

const ETAPES = ['Code actuel', 'Nouveau', 'Confirmer'] as const;
const TITRES = ['Tapez votre code actuel', 'Choisissez un nouveau code', 'Retapez le nouveau code'] as const;

/**
 * Modifier le code secret : code actuel, nouveau code, confirmation, puis PUT /me/code-secret.
 * Le serveur vérifie le code actuel (3 erreurs : compte bloqué 15 minutes) et déconnecte les autres appareils.
 */
export default function ModifierCode() {
  const api = useApi();
  const [etape, setEtape] = useState<0 | 1 | 2>(0);
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [fini, setFini] = useState(false);

  const enregistrer = async (pinActuel: string, nouveauPin: string) => {
    setEnvoi(true);
    const r = await appeler(() => api.PUT('/me/code-secret', { body: { pinActuel, nouveauPin } }));
    setEnvoi(false);
    if (r.ok) {
      // Face ID / empreinte garde l'ancien code : on le remplace (ou on désactive si le téléphone refuse).
      const tel = await biometrieActivee();
      if (tel && !(await activerBiometrie({ telephone: tel, pin: nouveauPin }))) await desactiverBiometrie();
      setFini(true);
      return;
    }
    const p = r.panne;
    // Code actuel faux : on recommence depuis le début ; nouveau code refusé : on le rechoisit.
    if (p.type === 'saisie' && p.probleme.code === 'CODE_SECRET_INCORRECT') { setActuel(''); setNouveau(''); setEtape(0); }
    else if (p.type === 'saisie') { setNouveau(''); setEtape(1); }
    setErreur(messagePanne(p));
  };

  const taper = (c: string) => {
    if (envoi || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length < 6) return;
    setCode('');
    if (etape === 0) { setActuel(suite); setEtape(1); return; }
    if (etape === 1) {
      if (suite === actuel) { setErreur("Choisissez un code différent de l'actuel."); return; }
      if (codeTropSimple(suite)) { setErreur('Code trop simple : évitez les chiffres identiques ou qui se suivent.'); return; }
      setNouveau(suite); setEtape(2); return;
    }
    if (suite !== nouveau) { setErreur('Les deux codes sont différents. Recommencez.'); setNouveau(''); setEtape(1); return; }
    enregistrer(actuel, suite);
  };

  if (fini) {
    return (
      <EcranCompte titre="Modifier le code secret">
        <Heros icone="coche" teinte="vert" titre="Code secret changé" texte="Utilisez-le à votre prochaine connexion. Vos autres appareils ont été déconnectés." />
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="terminer" libelle="RETOUR AUX PARAMÈTRES" ton="bleu" surAppui={() => router.back()} /></View>
      </EcranCompte>
    );
  }

  return (
    <EcranCompte titre="Modifier le code secret">
      <View accessibilityLabel={`Étape ${etape + 1} sur 3 : ${ETAPES[etape]}`} style={{ flexDirection: 'row', gap: 8 }}>
        {ETAPES.map((e, i) => (
          <View key={e} style={{ flex: 1, paddingBottom: 8, borderBottomWidth: 3, borderBottomColor: i < etape ? V3.bleu : i === etape ? C.orange : V3.gris }}>
            <Texte style={{ fontSize: 12, textAlign: 'center', fontFamily: i === etape ? F.tresGras : F.demi, color: i <= etape ? C.encre : C.gris }}>{`${i + 1}. ${e}`}</Texte>
          </View>
        ))}
      </View>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Texte testID="titre-etape" accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>{TITRES[etape]}</Texte>
        <CasesCode valeur={code} masque erreur={!!erreur} />
        {envoi ? <ActivityIndicator color={V3.bleu} accessibilityLabel="Enregistrement" />
          : erreur ? <MessageErreur>{erreur}</MessageErreur>
          : <Texte style={{ fontSize: 12, color: C.gris, textAlign: 'center' }}>6 chiffres, à garder secret</Texte>}
      </View>
      <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />
    </EcranCompte>
  );
}
