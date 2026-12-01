import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { useSession } from '../../session/ContexteSession';
import { terminer } from '../../session/navigation';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { BoutonPrincipal, EnteteSimple, MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { nomAppareil } from '../../suivi/appareil';
import { useJournal } from '../../suivi/ContexteJournal';

/** Écran V3 « Code secret » : 6 chiffres, tapés deux fois ; crée le compte et connecte le client. */
export default function CodeSecret() {
  const api = useApi();
  const { ouvrir } = useSession();
  const noter = useJournal();
  const { id, suite } = useLocalSearchParams<{ id: string; suite?: string }>();
  const [premier, setPremier] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [expiree, setExpiree] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const finaliser = async (pin: string) => {
    setEnvoi(true);
    const r = await appeler(() => api.POST('/inscriptions/{id}/finalisation', { params: { path: { id } }, body: { pin, appareil: nomAppareil() } }));
    if (r.ok) {
      noter('inscription_terminee');
      await ouvrir(r.donnees);
      setEnvoi(false);
      terminer(suite);
      return;
    }
    setEnvoi(false);
    setPremier(null);
    setCode('');
    const p = r.panne;
    if (p.type === 'saisie' && p.probleme.code === 'VALIDATION_ECHOUEE') { setErreur('Code trop simple : évitez les chiffres identiques ou qui se suivent.'); return; }
    if (p.type === 'saisie') { setExpiree(true); setErreur(p.probleme.detail ?? 'Inscription expirée.'); return; }
    setErreur(p.type === 'reseau' ? 'Pas de connexion internet. Réessayez.' : 'Un problème de notre côté. Réessayez.');
  };

  const taper = (c: string) => {
    if (envoi || code.length >= 6) return;
    const suiteCode = code + c;
    setCode(suiteCode);
    setErreur(null);
    if (suiteCode.length < 6) return;
    if (premier === null) { setPremier(suiteCode); setCode(''); return; }
    if (suiteCode !== premier) { setErreur('Les deux codes sont différents. Recommencez.'); setPremier(null); setCode(''); return; }
    finaliser(suiteCode);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Code secret" surRetour={() => router.back()} />
      <View style={s.contenu}>
        <Texte accessibilityRole="header" testID="titre-code-secret" style={s.titre}>{premier === null ? 'Choisissez votre code secret' : 'Retapez votre code secret'}</Texte>
        <Texte style={{ fontSize: 14, color: C.gris, textAlign: 'center' }}>6 chiffres, à garder secret. Il vous servira à vous connecter.</Texte>
        <CasesCode valeur={code} masque erreur={!!erreur} />
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        {expiree
          ? <BoutonPrincipal libelle="Recommencer l'inscription" surAppui={() => router.dismissTo('/compte/inscription')} />
          : <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { flex: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 18 },
  titre: { fontSize: 22, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
});
