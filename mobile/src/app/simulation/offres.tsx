import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSession } from '../../session/ContexteSession';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { classerOffres, construireRequete, formulesPour, libelleDuree, periode, valeurRequise, type OffreClassee, type Requete } from '../../simulation/offres';
import { estMoto, formaterMontant, libelleMoto, signatureTarif } from '../../simulation/regles';
import { useTarifs } from '../../simulation/useTarifs';
import { EcranPanne } from '../../ui/EcranPanne';
import { Pastille } from '../../ui/Garantie';
import { Icone } from '../../ui/Icone';
import { BarreEtapes, MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { useJournal } from '../../suivi/ContexteJournal';

function CarteOffre({ o, connecte }: { o: OffreClassee; connecte: boolean }) {
  const { offre, moinsChere, manquantes } = o;
  const noter = useJournal();
  const incomplete = manquantes.length > 0;
  const sans = manquantes.map((g) => g.libelle.toLowerCase()).join(', ');
  return (
    <View testID={`offre-${offre.compagnie.code}`} style={[s.carte, moinsChere && s.carteMoinsChere, incomplete && s.carteIncomplete]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={s.logo} accessible accessibilityRole="image" accessibilityLabel={`Logo ${offre.compagnie.nom}`}>
          <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: C.bleu }}>{offre.compagnie.code}</Texte>
        </View>
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <Texte style={{ fontSize: 16, fontFamily: F.tresGras }}>{offre.compagnie.nom}</Texte>
          {moinsChere && (
            <View style={[s.badge, { backgroundColor: '#EFFFE6' }]}><Icone nom="pouce" taille={16} couleur={C.vert} epaisseur={2} /><Texte style={[s.badgeTexte, { color: C.vert }]}>Moins cher</Texte></View>
          )}
          {incomplete && (
            <View style={[s.badge, { backgroundColor: '#FFF4D6' }]}><Icone nom="attention" taille={15} couleur="#6B4E00" epaisseur={2.2} /><Texte style={[s.badgeTexte, { color: '#6B4E00' }]}>{`Sans ${sans}`}</Texte></View>
          )}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 6, flexShrink: 1, flexWrap: 'wrap' }}>
          {offre.lignes.map((l) => <Pastille key={l.garantie.code} code={l.garantie.code} barree={l.statut !== 'ACCORDEE'} />)}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Texte testID={`total-${offre.compagnie.code}`} style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>{`${formaterMontant(offre.totalPrime)} F`}</Texte>
          <Texte style={{ fontSize: 11, color: C.gris }}>à payer, tout compris</Texte>
        </View>
      </View>
      {incomplete && (
        <Texte style={{ fontSize: 12, lineHeight: 17, color: '#6B4E00' }}>
          {`${manquantes.length > 1 ? 'Ces garanties ne sont pas couvertes' : `${manquantes[0].libelle} : pas couvert`} par ${offre.compagnie.nom}. Le prix est plus bas pour cette raison.`}
        </Texte>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Choisir ${offre.compagnie.nom}, ${formaterMontant(offre.totalPrime)} francs`}
        onPress={() => (noter('offre_choisie', { compagnie: offre.compagnie.code, moinsChere, connecte }), connecte
          ? router.push({ pathname: '/souscription/nouveau', params: { compagnie: offre.compagnie.code } })
          : router.push({ pathname: '/compte/inscription', params: { suite: '/simulation/offres' } }))}
        style={[s.choisir, moinsChere ? { backgroundColor: C.orange, borderWidth: 0 } : null]}>
        <Icone nom="coche" taille={20} couleur={moinsChere ? C.blanc : C.bleu} epaisseur={2.6} />
        <Texte style={{ fontSize: 16, fontFamily: F.tresGras, color: moinsChere ? C.blanc : C.bleu }}>Choisir</Texte>
      </Pressable>
    </View>
  );
}

/** Étape 3 sur 3 : les prix des assureurs pour la formule choisie (ou les garanties choisies). */
export default function Offres() {
  const { reponses: r } = useSimulation();
  const { etat } = useSession();
  const p = periode(r);
  const formule = formulesPour(r).find((f) => f.code === r.formule);
  const moto = estMoto(r);
  const vehicule = moto ? libelleMoto(r) : `${r.cv} CV`;
  const garanties = formule ? formule.garanties : r.garantiesPerso;
  // Voiture : sans sa valeur, vol et incendie ne seraient comptés qu'au minimum (reprise, retour arrière).
  const sansValeur = valeurRequise(r, garanties);
  useEffect(() => { if (sansValeur) router.replace('/simulation/valeur'); }, [sansValeur]);
  const requetes = useMemo((): Record<string, Requete> => (sansValeur ? {} : { offres: construireRequete(r, garanties, p.dureeMois, p.dateDebut, p.dateFin) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sansValeur, signatureTarif(r), p.dureeMois, p.dateDebut, p.dateFin, garanties.join()]);
  const { resultats, panne, chargement, recharger } = useTarifs(requetes);
  const resultat = resultats.offres;
  const classees = useMemo(() => (resultat ? classerOffres(resultat) : []), [resultat]);

  const aucune = (!!resultat && resultat.offres.length === 0) || (panne?.type === 'saisie' && panne.probleme.code === 'CATEGORIE_NON_SUPPORTEE');
  useEffect(() => { if (aucune) router.replace('/simulation/aucune-offre'); }, [aucune]);
  if (panne && panne.type !== 'saisie') return <EcranPanne panne={panne} surReessayer={recharger} surRevenir={() => router.back()} />;

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={3} libelle="Étape 3 sur 3 : les offres" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Les prix des assureurs</Texte>
        <View style={s.resume} accessible accessibilityLabel={`${moto ? vehicule : `${r.cv} chevaux`}, ${libelleDuree(p.dureeMois, p.jours)}, ${formule?.nom ?? 'garanties choisies'}`}>
          <Icone nom={moto ? 'moto' : 'auto'} taille={22} couleur={C.bleu} epaisseur={2} /><Texte style={s.resumeTexte}>{vehicule}</Texte>
          <Texte style={{ color: '#C9CCD8' }}>|</Texte>
          <Icone nom="calendrier" taille={20} couleur={C.bleu} epaisseur={2} /><Texte style={s.resumeTexte}>{libelleDuree(p.dureeMois, p.jours)}</Texte>
          <Texte style={{ color: '#C9CCD8' }}>|</Texte>
          <Texte style={s.resumeTexte}>{formule?.nom ?? 'Sur mesure'}</Texte>
        </View>
        {panne?.type === 'saisie' && !aucune && <MessageErreur>{panne.probleme.detail ?? 'Une réponse est à vérifier.'}</MessageErreur>}
        {chargement && <ActivityIndicator color={C.bleu} style={{ marginTop: 24 }} accessibilityLabel="Calcul des prix" />}
        {classees.map((o) => <CarteOffre key={o.offre.compagnie.code} o={o} connecte={etat.statut === 'connecte'} />)}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 14 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: C.doux, flexWrap: 'wrap' },
  resumeTexte: { fontSize: 13, fontFamily: F.demi },
  carte: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, gap: 12 },
  carteMoinsChere: { borderWidth: 3, borderColor: C.bleu },
  carteIncomplete: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#E8B100' },
  logo: { width: 64, height: 48, borderRadius: 12, borderWidth: 1, borderColor: C.ligne, backgroundColor: '#F4F6FF', alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 14 },
  badgeTexte: { fontSize: 12, fontFamily: F.tresGras },
  choisir: { height: 50, borderRadius: 14, borderWidth: 2, borderColor: C.bleu, backgroundColor: C.blanc, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
