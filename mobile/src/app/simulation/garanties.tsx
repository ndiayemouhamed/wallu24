import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import type { components } from '../../api/schema';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { garantieProposee, GARANTIES_SUR_VALEUR, valeurRequise } from '../../simulation/offres';
import { estMoto, lireMontant } from '../../simulation/regles';
import { EcranPanne } from '../../ui/EcranPanne';
import { Pastille } from '../../ui/Garantie';
import { Icone } from '../../ui/Icone';
import { BarreEtapes, BoutonPrincipal, Pied, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

type Garantie = components['schemas']['Garantie'];

/** Garanties choisies une à une. La RC est obligatoire : cochée et verrouillée (S5). */
export default function ChoixGaranties() {
  const api = useApi();
  const { reponses: r, modifier } = useSimulation();
  const [garanties, setGaranties] = useState<Garantie[] | null>(null);
  const [panne, setPanne] = useState<Panne | null>(null);
  const [choix, setChoix] = useState<string[]>(() => {
    const depart = r.garantiesPerso.includes('RC') ? r.garantiesPerso : ['RC', ...r.garantiesPerso];
    return depart.filter((g) => garantieProposee(r, g));
  });
  const charger = useCallback(() => {
    setPanne(null);
    appeler(() => api.GET('/branches/{id}/garanties', { params: { path: { id: r.brancheId ?? 1 } } }))
      .then((rep) => (rep.ok ? setGaranties(rep.donnees.filter((g) => garantieProposee(r, g.code))) : setPanne(rep.panne)));
  }, [api, r.brancheId, r.categorie]); // eslint-disable-line react-hooks/exhaustive-deps
  // Moto : vol et incendie se calculent sur la valeur de la moto, demandée à l'étape 1 (facultative).
  const sansValeur = estMoto(r) && !lireMontant(r.valeurDeclaree);
  const bloquee = (code: string) => sansValeur && (GARANTIES_SUR_VALEUR as readonly string[]).includes(code);
  useEffect(charger, [charger]);

  if (panne && panne.type !== 'saisie') return <EcranPanne panne={panne} surReessayer={charger} surRevenir={() => router.back()} />;
  const basculer = (g: Garantie) => {
    if (g.obligatoire || bloquee(g.code)) return;
    setChoix((c) => (c.includes(g.code) ? c.filter((x) => x !== g.code) : [...c, g.code]));
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={2} libelle="Étape 2 sur 3 : vos garanties" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Vos garanties</Texte>
        <Texte style={{ fontSize: 14, color: C.gris }}>Touchez une garantie pour l'ajouter ou l'enlever.</Texte>
        {!garanties ? <ActivityIndicator color={C.bleu} style={{ marginTop: 24 }} accessibilityLabel="Chargement" /> : garanties.map((g) => {
          const coche = (choix.includes(g.code) && !bloquee(g.code)) || g.obligatoire;
          return (
            <Pressable key={g.code} testID={`garantie-${g.code}`} accessibilityRole="checkbox" accessibilityState={{ checked: coche, disabled: g.obligatoire || bloquee(g.code) }}
              accessibilityLabel={g.obligatoire ? `${g.libelle}, obligatoire` : g.libelle} onPress={() => basculer(g)} style={[s.ligne, coche && s.ligneCochee]}>
              <Pastille code={g.code} taille={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>{g.libelle}</Texte>
                {g.obligatoire && <Texte style={{ fontSize: 12, color: C.gris }}>Obligatoire</Texte>}
                {bloquee(g.code) && <Texte style={{ fontSize: 12, color: C.gris }}>Indiquez d'abord la valeur de la moto (étape 1)</Texte>}
              </View>
              <View style={[s.case, coche && s.caseCochee]}>{coche && <Icone nom="coche" taille={16} couleur={C.blanc} epaisseur={3} />}</View>
            </Pressable>
          );
        })}
      </ScrollView>
      <Pied>
        <BoutonPrincipal testID="comparer-perso" libelle="Comparer" icone="fleche" desactive={!garanties}
          surAppui={() => {
            const garantiesPerso = choix.filter((g) => !bloquee(g));
            modifier({ formule: 'PERSO', garantiesPerso });
            router.push(valeurRequise(r, garantiesPerso) ? '/simulation/valeur' : '/simulation/offres');
          }} />
      </Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 12 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: C.ligne },
  ligneCochee: { borderWidth: 2, borderColor: C.bleu, backgroundColor: C.lavande },
  case: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: '#C9CCD8', alignItems: 'center', justifyContent: 'center' },
  caseCochee: { backgroundColor: C.bleu, borderColor: C.bleu },
});
