import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { BoutonPrincipal, BoutonSecondaire, EnteteSimple, MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

const ENVOYE: Record<string, (d: string) => string> = {
  EMAIL: (d) => (d === 'boîte de test' ? "Envoyé à la boîte de test de l'équipe" : `Envoyé par e-mail à ${d}`),
  SMS: (d) => `Envoyé par SMS au ${d}`,
  WHATSAPP: (d) => `Envoyé sur WhatsApp au ${d}`,
  JOURNAL: (d) => `Code en attente d'envoi pour le ${d} (essai)`,
  DEMO: (d) => `Mode essai : aucun code n'est envoyé au ${d}`,
};

/** Écran V3 « Code reçu » : 6 chiffres, vérifiés dès le dernier ; renvoi après le compte à rebours. */
export default function CodeRecu() {
  const api = useApi();
  const p = useLocalSearchParams<{ id: string; canal: string; destination: string; renvoi: string; demo?: string; suite?: string }>();
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [expiree, setExpiree] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [canal, setCanal] = useState(p.canal);
  const [destination, setDestination] = useState(p.destination);
  const [attente, setAttente] = useState(Number(p.renvoi) || 60);
  const [codeDemo, setCodeDemo] = useState(p.demo || '');

  useEffect(() => {
    if (attente <= 0) return;
    const t = setTimeout(() => setAttente((a) => a - 1), 1000);
    return () => clearTimeout(t);
  }, [attente]);

  const verifier = async (complet: string) => {
    setEnvoi(true);
    const r = await appeler(() => api.POST('/inscriptions/{id}/verification', { params: { path: { id: p.id } }, body: { code: complet } }));
    setEnvoi(false);
    if (r.ok) {
      router.replace({ pathname: '/compte/code-secret', params: { id: p.id, suite: p.suite ?? '/' } });
      return;
    }
    setCode('');
    const panne = r.panne;
    if (panne.type === 'saisie' && panne.probleme.code === 'INSCRIPTION_EXPIREE') { setExpiree(true); setErreur(panne.probleme.detail ?? 'Ce code n\'est plus valable.'); return; }
    if (panne.type === 'saisie') { setErreur(panne.probleme.detail ?? 'Code incorrect.'); return; }
    setErreur(panne.type === 'reseau' ? 'Pas de connexion internet. Réessayez.' : 'Un problème de notre côté. Réessayez.');
  };

  const taper = (c: string) => {
    if (envoi || expiree || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length === 6) verifier(suite);
  };

  const renvoyer = async () => {
    setErreur(null);
    const r = await appeler(() => api.POST('/inscriptions/{id}/renvoi', { params: { path: { id: p.id } } }));
    if (r.ok) {
      setCanal(r.donnees.canal); setDestination(r.donnees.destination); setAttente(r.donnees.renvoiDans); setCode('');
      setCodeDemo(r.donnees.codeDemo ?? '');
      return;
    }
    const panne = r.panne;
    if (panne.type === 'attente') { setAttente(panne.secondes); setErreur('Attendez avant de demander un nouveau code.'); return; }
    if (panne.type === 'saisie') { setExpiree(panne.probleme.code === 'INSCRIPTION_EXPIREE'); setErreur(panne.probleme.detail ?? 'Impossible de renvoyer le code.'); return; }
    setErreur(panne.type === 'reseau' ? 'Pas de connexion internet. Réessayez.' : 'Un problème de notre côté. Réessayez.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Créer un compte Walloo24" surRetour={() => router.back()} />
      <View style={s.contenu}>
        <Texte accessibilityRole="header" style={s.titre}>Code reçu</Texte>
        <Texte testID="destination" style={{ fontSize: 15, color: C.gris, textAlign: 'center' }}>{(ENVOYE[canal] ?? ENVOYE.SMS)(destination)}</Texte>
        {!!codeDemo && !expiree && (
          <View testID="encart-demo" style={s.demo}>
            <Texte style={{ fontSize: 14, color: C.encre, textAlign: 'center' }}>Mode essai : votre code est</Texte>
            <Texte style={{ fontSize: 28, fontFamily: F.tresGras, color: C.bleu, letterSpacing: 4 }}>{codeDemo}</Texte>
            <BoutonSecondaire testID="remplir-demo" libelle="Remplir le code" surAppui={() => { setCode(codeDemo); setErreur(null); verifier(codeDemo); }} />
          </View>
        )}
        <CasesCode valeur={code} erreur={!!erreur} />
        {erreur && <MessageErreur>{erreur}</MessageErreur>}
        {expiree ? (
          <BoutonPrincipal libelle="Recommencer l'inscription" surAppui={() => router.back()} />
        ) : (
          <>
            <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} desactive={envoi} />
            {attente > 0
              ? <Texte style={s.attente}>{`Nouveau code dans ${Math.floor(attente / 60)}:${String(attente % 60).padStart(2, '0')}`}</Texte>
              : <BoutonSecondaire testID="renvoyer" libelle="Recevoir un nouveau code" surAppui={renvoyer} />}
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { flex: 1, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 18, alignItems: 'stretch' },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
  attente: { textAlign: 'center', fontSize: 14, fontFamily: F.gras, color: C.gris },
  demo: { alignItems: 'center', gap: 6, padding: 14, borderRadius: 16, backgroundColor: '#FFF4D6', borderWidth: 1, borderColor: '#E8B100' },
});
