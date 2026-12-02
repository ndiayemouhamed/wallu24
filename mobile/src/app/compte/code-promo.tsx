import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import type { components } from '../../api/schema';
import { CADRE, EcranCompte, GRIS, Heros, Intertitre, Pastille } from '../../compte/composants';
import { messagePanne } from '../../compte/outils';
import { dateCourte } from '../../simulation/offres';
import { Icone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

type CodeClient = components['schemas']['CodePromoClient'];

const STATUTS: Record<CodeClient['statut'], { libelle: string; fond: string; texte: string }> = {
  DISPONIBLE: { libelle: 'Actif', fond: '#E3F5EA', texte: '#17663D' },
  A_VENIR: { libelle: 'À venir', fond: V3.jaune, texte: V3.jauneTexte },
  UTILISE: { libelle: 'Utilisé', fond: '#EEF0F6', texte: GRIS },
  EXPIRE: { libelle: 'Expiré', fond: '#EEF0F6', texte: GRIS },
  EPUISE: { libelle: 'Épuisé', fond: '#EEF0F6', texte: GRIS },
};

/**
 * Code promo : un pourcentage des frais d'opération, appliqué au prochain paiement (un seul code par
 * paiement, le plus avantageux). On y saisit aussi le code d'un parrain.
 */
export default function CodePromo() {
  const api = useApi();
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<CodeClient[]>([]);
  const [succes, setSucces] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(async () => {
    const r = await appeler(() => api.GET('/me/codes-promo'));
    if (r.ok) setCodes(r.donnees);
  }, [api]);
  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  const appliquer = async () => {
    setEnvoi(true); setErreur(null); setSucces(null);
    const r = await appeler(() => api.POST('/me/codes-promo', { body: { code } }));
    setEnvoi(false);
    if (!r.ok) { setErreur(messagePanne(r.panne)); return; }
    setSucces(r.donnees.message);
    setCode('');
    charger();
  };

  return (
    <EcranCompte titre="Code promo" pied={
      <View style={{ flexDirection: 'row' }}>
        <BoutonPilule testID="appliquer" libelle="APPLIQUER" icone="coche" desactive={envoi || code.trim().length < 3} surAppui={appliquer} />
      </View>
    }>
      <Heros icone="etiquette" teinte="orange" titre="Vous avez un code ?" texte="La réduction porte sur les frais d'opération de votre prochain paiement. Un code d'un parrain s'entre ici aussi." />
      <View style={{ gap: 6 }}>
        <Texte nativeID="libelle-code" style={{ fontSize: 13, fontFamily: F.gras, color: C.gris }}>Code promo ou de parrainage</Texte>
        <TextInput testID="champ-code-promo" accessibilityLabelledBy="libelle-code" accessibilityLabel="Code promo ou de parrainage" value={code}
          onChangeText={(t) => { setCode(t.toUpperCase().replace(/\s/g, '')); setErreur(null); setSucces(null); }}
          placeholder="Ex. : BIENVENUE" placeholderTextColor="#8A8E9C" autoCapitalize="characters" autoCorrect={false} maxLength={30}
          maxFontSizeMultiplier={ECHELLE_MAX} style={[s.champ, !!erreur && { borderColor: C.rouge }]} />
      </View>
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      {succes && (
        <View testID="succes" style={s.succes}>
          <Icone nom="coche" taille={20} couleur="#17663D" epaisseur={2.4} />
          <Texte style={{ flex: 1, fontSize: 13, lineHeight: 18, color: '#17663D', fontFamily: F.demi }}>{succes}</Texte>
        </View>
      )}
      {codes.length > 0 && (
        <View style={{ gap: 8 }}>
          <Intertitre>Mes codes</Intertitre>
          {codes.map((c) => {
            const st = STATUTS[c.statut];
            const actif = c.statut === 'DISPONIBLE' || c.statut === 'A_VENIR';
            return (
              <View key={c.code} testID={`code-${c.code}`} style={[s.carte, !actif && { opacity: 0.75 }]}>
                <Pastille icone="etiquette" teinte={actif ? 'vert' : 'bleu'} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texte numberOfLines={1} style={{ fontSize: 14, fontFamily: F.tresGras }}>{c.code}</Texte>
                  <Texte style={{ fontSize: 12, color: GRIS }}>
                    {`-${c.pourcentage} % · ${c.statut === 'UTILISE' && c.utiliseLe ? `utilisé le ${dateCourte(c.utiliseLe.slice(0, 10))}` : `jusqu'au ${dateCourte(c.fin)}`}`}
                  </Texte>
                </View>
                <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: st.fond }}>
                  <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: st.texte }}>{st.libelle}</Texte>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  champ: { height: 58, paddingHorizontal: 16, borderWidth: 1.5, borderColor: V3.pointille, borderRadius: 14, fontFamily: F.tresGras, fontSize: 18, letterSpacing: 1, color: C.encre },
  succes: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#E3F5EA' },
  carte: { borderWidth: 1, borderColor: CADRE, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
