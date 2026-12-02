import { Pressable, StyleSheet, View } from 'react-native';
import { formaterChassis, formaterPlaque, type TypeIdentifiant } from '../souscription/outils';
import { Icone } from './Icone';
import { Texte } from './composants';
import { C, F } from './theme';
import { V3 } from './v3';

/** Ce que le client saisit pour identifier son véhicule, selon qu'il a une plaque ou non. */
export const IDENTIFIANT = {
  plaque: { libelle: "N° d'immatriculation", exemple: 'AB 123 YZ', longueur: 10, aide: 'Sur la plaque : 2 lettres, 3 chiffres (4 sur les anciennes), 2 lettres.' },
  chassis: { libelle: 'N° de châssis', exemple: 'VF1RFB00X12345678', longueur: 17, aide: '17 lettres et chiffres, sur la carte grise (n° de série).' },
} as const;

export function formaterIdentifiant(type: TypeIdentifiant, saisie: string): string {
  return type === 'plaque' ? formaterPlaque(saisie) : formaterChassis(saisie);
}

/** « J'ai la plaque » / « Pas de plaque » : la seconde fait saisir le numéro de châssis. */
export function ChoixIdentifiant({ type, surChoix }: { type: TypeIdentifiant; surChoix: (t: TypeIdentifiant) => void }) {
  return (
    <View accessibilityRole="radiogroup" style={s.ligne}>
      {([['plaque', "J'ai la plaque", 'plaque'], ['chassis', 'Pas de plaque', 'document']] as const).map(([t, libelle, icone]) => {
        const actif = type === t;
        return (
          <Pressable key={t} testID={`identifiant-${t}`} accessibilityRole="radio" accessibilityState={{ checked: actif }} onPress={() => surChoix(t)}
            style={[s.option, actif ? { backgroundColor: V3.bleu, borderColor: V3.bleu } : { backgroundColor: C.blanc, borderColor: C.ligne }]}>
            <Icone nom={icone} taille={18} couleur={actif ? C.blanc : V3.bleu} epaisseur={2} />
            <Texte style={{ fontSize: 13, fontFamily: actif ? F.tresGras : F.gras, color: actif ? C.blanc : V3.bleu }}>{libelle}</Texte>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  ligne: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
});
