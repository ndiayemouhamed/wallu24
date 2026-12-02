import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { EcranCompte, Heros } from '../../compte/composants';
import { messagePanne } from '../../compte/outils';
import { activerBiometrie, nomBiometrie } from '../../session/biometrie';
import { useSession } from '../../session/ContexteSession';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

/**
 * Activer Face ID / empreinte : le client tape son code secret (vérifié par le serveur),
 * puis le téléphone le garde derrière sa biométrie pour les prochaines connexions.
 */
export default function Biometrie() {
  const api = useApi();
  const { etat } = useSession();
  const telephone = etat.statut === 'connecte' ? etat.moi.telephone : undefined;
  const [nom, setNom] = useState<'Face ID' | 'Empreinte digitale'>('Face ID');
  const visage = nom === 'Face ID';
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [fini, setFini] = useState(false);
  useEffect(() => { nomBiometrie().then(setNom); }, []);

  const activer = async (pin: string) => {
    if (!telephone) return;
    setEnvoi(true);
    const r = await appeler(() => api.POST('/me/code-secret/verification', { body: { pin } }));
    if (!r.ok) { setEnvoi(false); setCode(''); setErreur(messagePanne(r.panne)); return; }
    const ok = await activerBiometrie({ telephone, pin });
    setEnvoi(false);
    setCode('');
    if (ok) setFini(true);
    else setErreur(`${visage ? 'Face ID' : "L'empreinte"} n'a pas pu être activé${visage ? '' : 'e'}. Réessayez.`);
  };
  const taper = (c: string) => {
    if (envoi || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length === 6) activer(suite);
  };

  if (fini) {
    return (
      <EcranCompte titre={nom}>
        <Heros icone="coche" teinte="vert" titre={visage ? 'Face ID activé' : 'Empreinte digitale activée'} texte={`À votre prochaine connexion, utilisez ${visage ? 'Face ID' : 'votre empreinte'} au lieu de taper votre code secret.`} />
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="terminer" libelle="RETOUR AUX PARAMÈTRES" ton="bleu" surAppui={() => router.back()} /></View>
      </EcranCompte>
    );
  }
  return (
    <EcranCompte titre={nom}>
      <Heros icone="empreinte" teinte="violet" titre={visage ? 'Activer Face ID' : "Activer l'empreinte digitale"} texte="Tapez votre code secret une dernière fois : le téléphone le gardera, protégé par votre visage ou votre empreinte." />
      <View style={{ alignItems: 'center', gap: 14 }}>
        <CasesCode valeur={code} masque erreur={!!erreur} />
        {envoi ? <ActivityIndicator color={V3.bleu} accessibilityLabel="Vérification" />
          : erreur ? <MessageErreur>{erreur}</MessageErreur>
          : <Texte style={{ fontSize: 12, color: C.gris, fontFamily: F.demi }}>Votre code secret</Texte>}
      </View>
      <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />
    </EcranCompte>
  );
}
