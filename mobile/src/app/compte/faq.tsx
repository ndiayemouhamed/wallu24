import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { CADRE, EcranCompte, GRIS } from '../../compte/composants';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { V3 } from '../../ui/v3';

/** Réponses tirées des règles déjà en place dans l'application (prix garanti 30 min, tiers payeur, moyens de paiement…). */
const QUESTIONS: { question: string; reponse: string }[] = [
  { question: 'Où trouver mon attestation ?', reponse: 'Après le paiement, elle apparaît dans Mes contrats. Touchez « Attestation » pour la télécharger ou la partager.' },
  { question: 'Comment payer ?', reponse: "Par Wave, Orange Money, Free Money ou carte Mastercard, sur l'écran de paiement." },
  { question: 'Mon prix va-t-il changer ?', reponse: "Le prix d'une offre est garanti 30 minutes. Ensuite, il est recalculé avant le paiement." },
  { question: 'Un proche peut-il payer pour moi ?', reponse: 'Oui. Choisissez « Un proche paie » : il reçoit un lien de paiement par SMS.' },
  { question: 'Comment déclarer un accident ?', reponse: 'Ouvrez Sinistres dans la barre du bas, puis suivez les 3 étapes avec photos.' },
  { question: "J'ai oublié mon code secret", reponse: 'Écrivez au service client : un conseiller vous aide à en créer un nouveau.' },
];

/** « Prix » trouve « prix » et « Prîx » : sans accents ni majuscules. */
const simple = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Faq() {
  const [recherche, setRecherche] = useState('');
  const [ouverte, setOuverte] = useState<number | null>(0);
  const mots = simple(recherche).split(/\s+/).filter(Boolean);
  const trouvees = QUESTIONS.map((q, i) => ({ ...q, i })).filter((q) => mots.every((m) => simple(`${q.question} ${q.reponse}`).includes(m)));

  return (
    <EcranCompte titre="Questions fréquentes">
      <View style={s.recherche}>
        <Icone nom="loupe" taille={20} couleur={GRIS} epaisseur={2} />
        <TextInput testID="champ-recherche" accessibilityLabel="Rechercher une question" value={recherche} onChangeText={setRecherche}
          placeholder="Rechercher une question" placeholderTextColor="#767A88" maxFontSizeMultiplier={ECHELLE_MAX} style={s.champ} />
      </View>
      {trouvees.map((q) => {
        const ouvert = ouverte === q.i || mots.length > 0;
        return (
          <View key={q.i} style={s.carte}>
            <Pressable testID={`question-${q.i}`} accessibilityRole="button" accessibilityState={{ expanded: ouvert }} onPress={() => setOuverte(ouverte === q.i ? null : q.i)} style={s.question}>
              <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.tresGras, color: V3.bleu }}>{q.question}</Texte>
              <View style={{ transform: [{ rotate: ouvert ? '180deg' : '0deg' }] }}><Icone nom="bas" taille={18} couleur={V3.bleu} epaisseur={2.2} /></View>
            </Pressable>
            {ouvert && <Texte style={s.reponse}>{q.reponse}</Texte>}
          </View>
        );
      })}
      {trouvees.length === 0 && <Texte testID="aucune-question" style={{ fontSize: 14, color: C.gris, textAlign: 'center' }}>Aucune question ne correspond.</Texte>}
      <Pressable testID="lien-service-client" accessibilityRole="button" onPress={() => router.push('/compte/service-client')} style={s.lien}>
        <Icone nom="combine" taille={18} couleur={V3.bleu} epaisseur={2} />
        <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: V3.bleu }}>Pas de réponse ? Contactez-nous</Texte>
      </Pressable>
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  recherche: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#F5F6FB' },
  champ: { flex: 1, minWidth: 0, minHeight: 48, fontFamily: F.normal, fontSize: 15, color: C.encre },
  carte: { borderWidth: 1, borderColor: CADRE, borderRadius: 18, overflow: 'hidden' },
  question: { minHeight: 56, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  reponse: { paddingHorizontal: 14, paddingBottom: 14, fontSize: 13, lineHeight: 19, color: C.gris },
  lien: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
});
