import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui, construireRequete, dateAbregee, dateFin, dateLongue, DUREES, formulesPour, prixDepart, valeurRequise } from '../../simulation/offres';
import { estMoto, formaterMontant, libelleCarburant, libelleMoto, signatureTarif } from '../../simulation/regles';
import { useTarifs } from '../../simulation/useTarifs';
import { EcranPanne } from '../../ui/EcranPanne';
import { LIBELLES, Pastille } from '../../ui/Garantie';
import { Icone } from '../../ui/Icone';
import { BarreEtapes, BoutonPrincipal, MessageErreur, Pied, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

function Niveau({ n }: { n: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }} accessible accessibilityLabel={`Niveau ${n} sur 3`}>
      {[0, 1, 2].map((i) => <Icone key={i} nom="bouclier" taille={18} couleur={i < n ? C.bleu : '#D5D7DE'} epaisseur={2.2} />)}
    </View>
  );
}

/** Jours proposés pour le début, à partir d'aujourd'hui. */
const JOURS_DEBUT = 31;

/**
 * Étape 2 sur 3 : durée (ou dates de début et de fin), formule, avec le prix de départ de chaque formule.
 * La fin se choisit parmi les 12 échéances mensuelles : le tarif est au mois (prime annuelle × mois / 12).
 */
export default function Formules() {
  const { reponses: r, modifier } = useSimulation();
  const [choixDate, setChoixDate] = useState(false);
  const jour = aujourdhui();
  const dateDebut = r.dateDebut ?? ajouterJours(jour, 1);
  const fin = dateFin(dateDebut, r.dureeMois);
  const FORMULES = formulesPour(r);
  const requetes = useMemo(() => Object.fromEntries(FORMULES.map((f) => [f.code, construireRequete(r, f.garanties, r.dureeMois, dateDebut)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signatureTarif(r), r.dureeMois, dateDebut, FORMULES]);
  const { resultats, panne, chargement, recharger } = useTarifs(requetes);

  const aucune = !chargement && !panne && FORMULES.every((f) => resultats[f.code]?.offres.length === 0);
  const nonSupportee = panne?.type === 'saisie' && panne.probleme.code === 'CATEGORIE_NON_SUPPORTEE';
  useEffect(() => { if (aucune || nonSupportee) router.replace('/simulation/aucune-offre'); }, [aucune, nonSupportee]);

  if (panne && panne.type !== 'saisie') {
    return <EcranPanne panne={panne} surReessayer={recharger} surRevenir={() => router.back()}
      resume={estMoto(r) ? libelleMoto(r) : [libelleCarburant(r), `${r.cv} CV`, r.valeurDeclaree ? `${r.valeurDeclaree} F` : null].filter(Boolean).join(' · ')} moto={estMoto(r)} />;
  }
  const formule = r.formule === 'PERSO' ? 'CONFORT' : r.formule;

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={2} libelle="Étape 2 sur 3 : votre formule" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu}>
        <Texte accessibilityRole="header" style={s.titre}>Choisissez votre protection</Texte>

        <Texte style={s.sousTitre}>Pour combien de temps ?</Texte>
        <View accessibilityRole="radiogroup" accessibilityLabel="Durée" style={{ flexDirection: 'row', gap: 8 }}>
          {DUREES.map((d) => {
            const choisie = r.dureeMois === d;
            return (
              <Pressable key={d} testID={`duree-${d}`} accessibilityRole="radio" accessibilityState={{ checked: choisie }} onPress={() => modifier({ dureeMois: d })}
                style={[s.puce, choisie && s.puceChoisie]}>
                <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: choisie ? C.blanc : C.encre }}>{`${d} mois`}</Texte>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          <Texte testID="periode" style={{ fontSize: 14, color: C.gris }}>{`Du ${dateAbregee(dateDebut)} au ${dateAbregee(fin)} · `}</Texte>
          <Pressable testID="changer-dates" accessibilityRole="button" accessibilityLabel={choixDate ? 'Fermer le choix des dates' : 'Changer les dates de début et de fin'}
            accessibilityState={{ expanded: choixDate }} onPress={() => setChoixDate(!choixDate)} hitSlop={10}>
            <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>{choixDate ? 'fermer' : 'changer'}</Texte>
          </Pressable>
        </View>
        {choixDate && (
          <View style={{ gap: 8 }}>
            <Texte style={s.etiquette}>Début</Texte>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Date de début">
              {Array.from({ length: JOURS_DEBUT }, (_, n) => {
                const d = ajouterJours(jour, n);
                const choisie = d === dateDebut;
                const [jourSemaine, num] = dateLongue(d).split(' ');
                const mois = dateAbregee(d).split(' ')[1];
                return (
                  <Pressable key={d} testID={`debut-${d}`} accessibilityRole="radio" accessibilityState={{ checked: choisie }} accessibilityLabel={n === 0 ? "Aujourd'hui" : dateLongue(d)}
                    onPress={() => modifier({ dateDebut: d })} style={[s.jour, choisie && s.puceChoisie]}>
                    <Texte style={{ fontSize: 12, color: choisie ? C.blanc : C.gris }}>{n === 0 ? "auj." : jourSemaine.slice(0, 3)}</Texte>
                    <Texte style={{ fontSize: 20, fontFamily: F.tresGras, color: choisie ? C.blanc : C.encre }}>{num}</Texte>
                    <Texte style={{ fontSize: 11, color: choisie ? C.blanc : C.gris }}>{mois}</Texte>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Texte style={s.etiquette}>Fin</Texte>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Date de fin">
              {Array.from({ length: 12 }, (_, i) => {
                const mois = i + 1;
                const d = dateFin(dateDebut, mois);
                const choisie = mois === r.dureeMois;
                return (
                  <Pressable key={mois} testID={`fin-${mois}`} accessibilityRole="radio" accessibilityState={{ checked: choisie }}
                    accessibilityLabel={`Jusqu'au ${dateLongue(d)}, ${mois} mois`}
                    onPress={() => modifier({ dureeMois: mois })} style={[s.fin, choisie && s.puceChoisie]}>
                    <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: choisie ? C.blanc : C.encre }}>{dateAbregee(d)}</Texte>
                    <Texte style={{ fontSize: 11, color: choisie ? C.blanc : C.gris }}>{`${mois} mois`}</Texte>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {panne?.type === 'saisie' && !nonSupportee && <MessageErreur>{panne.probleme.detail ?? 'Une réponse est à vérifier.'}</MessageErreur>}

        <View accessibilityRole="radiogroup" accessibilityLabel="Formule" style={{ gap: 12 }}>
          {FORMULES.map((f) => {
            const choisie = formule === f.code;
            const prix = prixDepart(resultats[f.code]);
            return (
              <Pressable key={f.code} testID={`formule-${f.code}`} accessibilityRole="radio" accessibilityState={{ checked: choisie }}
                accessibilityLabel={`${f.nom}, ${prix === null ? 'prix en cours de calcul' : `dès ${formaterMontant(prix)} francs`}`}
                onPress={() => modifier({ formule: f.code })} style={[s.carte, choisie && s.carteChoisie]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <View style={{ gap: 6 }}>
                    <Texte style={{ fontSize: 19, fontFamily: F.tresGras, color: C.bleu }}>{f.nom}</Texte>
                    <Niveau n={f.niveau} />
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Texte style={{ fontSize: 12, color: C.gris }}>dès</Texte>
                    {prix === null ? <ActivityIndicator color={C.bleu} /> : <Texte testID={`prix-${f.code}`} style={{ fontSize: 22, fontFamily: F.tresGras }}>{`${formaterMontant(prix)} F`}</Texte>}
                  </View>
                </View>
                {valeurRequise(r, f.garanties) && (
                  <Texte style={{ fontSize: 12, color: C.gris }}>Prix exact après la valeur de la voiture</Texte>
                )}
                <View style={{ gap: 8 }}>
                  {f.garanties.map((g) => (
                    <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Pastille code={g} />
                      <Texte style={{ fontSize: 13, fontFamily: F.demi }}>{LIBELLES[g] ?? g}</Texte>
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Pressable accessibilityRole="link" onPress={() => router.push('/simulation/garanties')} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>Choisir moi-même les garanties</Texte>
        </Pressable>
      </ScrollView>
      <Pied>
        <BoutonPrincipal testID="comparer" libelle="Comparer" icone="fleche" desactive={chargement || !!panne}
          surAppui={() => {
            modifier({ formule });
            const garanties = FORMULES.find((f) => f.code === formule)?.garanties ?? [];
            router.push(valeurRequise(r, garanties) ? '/simulation/valeur' : '/simulation/offres');
          }} />
      </Pied>
    </View>
  );
}


const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 14 },
  titre: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu },
  sousTitre: { fontSize: 16, fontFamily: F.tresGras, color: C.bleu },
  puce: { flex: 1, height: 52, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center' },
  puceChoisie: { backgroundColor: C.bleu, borderColor: C.bleu },
  etiquette: { fontSize: 13, fontFamily: F.gras, color: C.encre },
  fin: { minWidth: 96, height: 56, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', gap: 2 },
  jour: { width: 64, height: 76, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, alignItems: 'center', justifyContent: 'center', gap: 2 },
  carte: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, gap: 12 },
  carteChoisie: { borderWidth: 3, borderColor: C.bleu, backgroundColor: C.lavande },
});
