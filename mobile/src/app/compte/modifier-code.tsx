import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AvisBientot, EcranCompte } from '../../compte/composants';
import { codeTropSimple } from '../../compte/outils';
import { CasesCode, Clavier } from '../../ui/Clavier';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

const ETAPES = ['Code actuel', 'Nouveau', 'Confirmer'] as const;
const TITRES = ['Tapez votre code actuel', 'Choisissez un nouveau code', 'Retapez le nouveau code'] as const;

/**
 * Modifier le code secret : code actuel, nouveau code, confirmation.
 * L'enregistrement par l'API arrive à la prochaine PR : à la fin, l'écran dit que le code n'a pas changé.
 */
export default function ModifierCode() {
  const [etape, setEtape] = useState<0 | 1 | 2 | 3>(0);
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);

  const taper = (c: string) => {
    if (etape > 2 || code.length >= 6) return;
    const suite = code + c;
    setCode(suite);
    setErreur(null);
    if (suite.length < 6) return;
    setCode('');
    if (etape === 1 && suite === codes[0]) { setErreur("Choisissez un code différent de l'actuel."); return; }
    if (etape === 1 && codeTropSimple(suite)) { setErreur('Code trop simple : évitez les chiffres identiques ou qui se suivent.'); return; }
    if (etape === 2 && suite !== codes[1]) { setErreur('Les deux codes sont différents. Recommencez.'); setCodes(codes.slice(0, 1)); setEtape(1); return; }
    setCodes([...codes, suite]);
    setEtape((etape + 1) as 1 | 2 | 3);
  };

  const active = Math.min(etape, 2);
  return (
    <EcranCompte titre="Modifier le code secret">
      <View accessibilityLabel={`Étape ${active + 1} sur 3 : ${ETAPES[active]}`} style={{ flexDirection: 'row', gap: 8 }}>
        {ETAPES.map((e, i) => (
          <View key={e} style={{ flex: 1, paddingBottom: 8, borderBottomWidth: 3, borderBottomColor: i < active || etape === 3 ? V3.bleu : i === active ? C.orange : V3.gris }}>
            <Texte style={{ fontSize: 12, textAlign: 'center', fontFamily: i === active && etape < 3 ? F.tresGras : F.demi, color: i <= active ? C.encre : C.gris }}>{`${i + 1}. ${e}`}</Texte>
          </View>
        ))}
      </View>
      {etape < 3 ? (
        <>
          <View style={{ alignItems: 'center', gap: 14 }}>
            <Texte testID="titre-etape" accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: V3.bleu, textAlign: 'center' }}>{TITRES[active]}</Texte>
            <CasesCode valeur={code} masque erreur={!!erreur} />
            {erreur ? <MessageErreur>{erreur}</MessageErreur> : <Texte style={{ fontSize: 12, color: C.gris, textAlign: 'center' }}>6 chiffres, à garder secret</Texte>}
          </View>
          <Clavier surChiffre={taper} surEffacer={() => setCode((c) => c.slice(0, -1))} />
        </>
      ) : (
        <>
          <AvisBientot testID="avis-bientot">Le changement du code secret arrive dans une prochaine version. Votre code n'a pas été modifié.</AvisBientot>
          <View style={{ flexDirection: 'row' }}><BoutonPilule testID="terminer" libelle="RETOUR AUX PARAMÈTRES" ton="bleu" surAppui={() => router.back()} /></View>
        </>
      )}
    </EcranCompte>
  );
}
