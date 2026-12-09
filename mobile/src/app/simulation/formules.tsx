import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui, construireRequete, dateAbregee, dateFin, decouperDuree, DUREES, finDuree, formulesPour, libelleDuree, periode, prixDepart, valeurRequise } from '../../simulation/offres';
import { estMoto, formaterMontant, libelleCarburant, libelleMoto, signatureTarif, type Reponses } from '../../simulation/regles';
import { useTarifs } from '../../simulation/useTarifs';
import { Calendrier } from '../../ui/Calendrier';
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

/** Début au plus tard dans 90 jours. */
const JOURS_DEBUT_MAX = 90;

/** Nouveau début : la durée en mois est gardée ; une fin au jour près est décalée d'autant. */
function nouveauDebut(r: Pick<Reponses, 'dateDebut' | 'dureeMois' | 'dateFin'>, debut: string): Partial<Reponses> {
  const p = periode(r);
  return { dateDebut: debut, dateFin: p.jours ? finDuree(debut, p.dureeMois, p.jours) : null };
}

/** Fin choisie au calendrier : mois entiers seuls → durée en mois ; sinon fin au jour près. */
function nouvelleFin(debut: string, fin: string): Partial<Reponses> {
  const { mois, jours } = decouperDuree(debut, fin);
  return { dureeMois: mois, dateFin: jours ? fin : null };
}

/**
 * Étape 2 sur 3 : durée (ou dates de début et de fin au calendrier), formule, avec le prix de départ
 * de chaque formule. Une fin au jour près est tarifée au prorata des jours par le serveur.
 */
export default function Formules() {
  const { reponses: r, modifier } = useSimulation();
  const [choixDate, setChoixDate] = useState(false);
  const [champ, setChamp] = useState<'debut' | 'fin'>('fin');
  const jour = aujourdhui();
  const p = periode(r, jour);
  const FORMULES = formulesPour(r);
  const requetes = useMemo(() => Object.fromEntries(FORMULES.map((f) => [f.code, construireRequete(r, f.garanties, p.dureeMois, p.dateDebut, p.dateFin)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signatureTarif(r), p.dureeMois, p.dateDebut, p.dateFin, FORMULES]);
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
            const choisie = !p.jours && p.dureeMois === d;
            return (
              <Pressable key={d} testID={`duree-${d}`} accessibilityRole="radio" accessibilityState={{ checked: choisie }} onPress={() => modifier({ dureeMois: d, dateFin: null })}
                style={[s.puce, choisie && s.puceChoisie]}>
                <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: choisie ? C.blanc : C.encre }}>{`${d} mois`}</Texte>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          <Texte testID="periode" style={{ fontSize: 14, color: C.gris }}>{`Du ${dateAbregee(p.dateDebut)} au ${dateAbregee(p.fin)} · `}</Texte>
          <Pressable testID="changer-dates" accessibilityRole="button" accessibilityLabel={choixDate ? 'Fermer le choix des dates' : 'Changer les dates de début et de fin'}
            accessibilityState={{ expanded: choixDate }} onPress={() => setChoixDate(!choixDate)} hitSlop={10}>
            <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>{choixDate ? 'fermer' : 'changer'}</Texte>
          </Pressable>
        </View>
        {choixDate && (
          <View style={s.panneau}>
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['debut', 'fin'] as const).map((quoi) => {
                const actif = champ === quoi;
                return (
                  <Pressable key={quoi} testID={`champ-${quoi}`} accessibilityRole="tab" accessibilityState={{ selected: actif }}
                    onPress={() => setChamp(quoi)} style={[s.champ, actif && s.champActif]}>
                    <Texte style={{ fontSize: 12, color: C.gris }}>{quoi === 'debut' ? 'Début' : 'Fin'}</Texte>
                    <Texte style={{ fontSize: 15, fontFamily: F.tresGras, color: C.encre }}>{dateAbregee(quoi === 'debut' ? p.dateDebut : p.fin)}</Texte>
                  </Pressable>
                );
              })}
            </View>
            {champ === 'debut' ? (
              <Calendrier key="debut" testID="calendrier-debut" libelle="Date de début" valeur={p.dateDebut} min={jour} max={ajouterJours(jour, JOURS_DEBUT_MAX)}
                surChoix={(d) => { modifier(nouveauDebut(r, d)); setChamp('fin'); }} />
            ) : (
              <Calendrier key={`fin-${p.dateDebut}`} testID="calendrier-fin" libelle="Date de fin" valeur={p.fin}
                min={dateFin(p.dateDebut, 1)} max={dateFin(p.dateDebut, 12)} plage={[p.dateDebut, p.fin]}
                surChoix={(d) => modifier(nouvelleFin(p.dateDebut, d))} />
            )}
            <Texte testID="duree" style={{ fontSize: 13, color: C.gris }}>
              {`Durée : ${libelleDuree(p.dureeMois, p.jours)}${p.jours ? ' · prix au prorata des jours' : ''}`}
            </Texte>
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
  panneau: { padding: 12, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, gap: 10 },
  champ: { flexGrow: 1, flexBasis: 120, minWidth: 0, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, gap: 2 },
  champActif: { borderWidth: 2, borderColor: C.bleu, backgroundColor: C.lavande },
  carte: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, gap: 12 },
  carteChoisie: { borderWidth: 3, borderColor: C.bleu, backgroundColor: C.lavande },
});
