import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { appeler, type Objet, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { Etat } from '../../objets/composants';
import { description, etatAssurance, etatVisite, reponsesDepuisObjet } from '../../objets/outils';
import { accueil, retour } from '../../session/navigation';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { aujourdhui } from '../../simulation/offres';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { BoutonCarte, BoutonPilule, CarreVoiture, EcranCarte, estVehiculeMoto, Plaque, V3 } from '../../ui/v3';

/** Mes objets (maquette V3 « mes objets ») : véhicules du client, état de l'assurance et de la visite technique. */
export default function MesObjets() {
  const api = useApi();
  const { recommencer, modifier } = useSimulation();
  const [objets, setObjets] = useState<Objet[] | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [recherche, setRecherche] = useState('');

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/objets'));
    if (r.ok) setObjets(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setObjets([]);
  }, [api]);
  // Rechargée au retour d'un ajout ou d'une modification.
  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!objets) return <Chargement libelle="Chargement de vos véhicules" />;

  const jour = aujourdhui();
  const cle = recherche.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const liste = cle ? objets.filter((o) => o.immatriculation.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(cle)) : objets;
  const assurer = (o: Objet) => { recommencer(); modifier(reponsesDepuisObjet(o)); router.push('/simulation/vehicule'); };
  const ajouter = () => router.push('/objets/ajout');

  return (
    <EcranCarte titre="Mes objets" surRetour={retour} surFermer={accueil}
      pied={<BoutonPilule testID="ajouter" libelle="AJOUTER UN VÉHICULE" icone="plus" ton="bleu" surAppui={ajouter} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <View accessible accessibilityRole="tab" accessibilityState={{ selected: true }} style={[s.puce, { backgroundColor: V3.bleu }]}>
          <Icone nom="auto" taille={20} couleur={C.blanc} epaisseur={2} />
          <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: C.blanc }}>{`Véhicules · ${objets.length}`}</Texte>
        </View>
        <View accessible accessibilityLabel="Logement, bientôt disponible" style={[s.puce, { backgroundColor: V3.doux }]}>
          <Icone nom="maison" taille={20} couleur={C.gris} epaisseur={2} />
          <Texte style={{ fontSize: 13, fontFamily: F.gras, color: C.gris }}>Logement · bientôt</Texte>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={s.recherche}>
          <Icone nom="loupe" taille={20} couleur={C.gris} epaisseur={2} />
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="recherche" accessibilityLabel="Rechercher une immatriculation" placeholder="Immatriculation" placeholderTextColor="#6B6E75"
            autoCapitalize="characters" autoCorrect={false} value={recherche} onChangeText={setRecherche}
            style={{ flex: 1, minWidth: 0, fontSize: 15, fontFamily: F.demi, color: C.encre, paddingVertical: 12 }} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Ajouter un véhicule" onPress={ajouter} style={s.plus}>
          <Icone nom="plus" taille={24} couleur={C.blanc} epaisseur={2.6} />
        </Pressable>
      </View>

      {objets.length === 0 && (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
          <Icone nom="objets" taille={48} couleur={C.inactif} epaisseur={1.6} />
          <Texte style={{ color: C.gris, textAlign: 'center' }}>Vos véhicules apparaîtront ici : ajoutez-les, ou ils s'ajoutent tout seuls quand vous les assurez.</Texte>
        </View>
      )}
      {objets.length > 0 && liste.length === 0 && <Texte style={{ color: C.gris, textAlign: 'center', paddingVertical: 16 }}>Aucun véhicule avec cette immatriculation.</Texte>}

      {liste.map((o) => {
        const assurance = etatAssurance(o, jour);
        const visite = etatVisite(o.finVisiteTechnique ?? null, jour);
        return (
          <View key={o.id} testID={`objet-${o.immatriculation}`} style={s.carte}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${o.immatriculation}, ${description(o)}, ${assurance.libelle}`}
              onPress={() => router.push(`/objets/${o.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <CarreVoiture taille={48} moto={estVehiculeMoto(o.vehicule)} />
              <View style={{ flex: 1, gap: 6 }}>
                <Plaque numero={o.immatriculation} grand />
                <Texte style={{ fontSize: 13, fontFamily: F.demi, color: C.gris }}>{description(o)}</Texte>
              </View>
              <View style={s.rond}><Icone nom="fleche" taille={16} couleur={V3.bleu} epaisseur={2.4} /></View>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Etat ton={assurance.ton} icone="bouclier" libelle={assurance.libelle} />
              {visite && <Etat ton={visite.ton} icone="calendrier" libelle={visite.libelle} />}
            </View>
            {assurance.aAssurer && (
              <View style={{ flexDirection: 'row' }}>
                <BoutonCarte testID={`assurer-${o.immatriculation}`} libelle="Assurer ce véhicule" icone="bouclier" fond={C.orange} couleur={C.blanc} surAppui={() => assurer(o)} />
              </View>
            )}
          </View>
        );
      })}
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  puce: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 14, borderRadius: 999 },
  recherche: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 16, borderRadius: 999, backgroundColor: V3.doux },
  plus: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  carte: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, gap: 10 },
  rond: { width: 32, height: 32, borderRadius: 16, backgroundColor: V3.lavande, alignItems: 'center', justifyContent: 'center' },
});
