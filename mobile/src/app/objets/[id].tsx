import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { appeler, type Objet, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { Encadre } from '../../objets/composants';
import { caracteristiques, description, etatAssurance, etatVisite, reponsesDepuisObjet, TONS } from '../../objets/outils';
import { accueil, retour } from '../../session/navigation';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import { nomFormule } from '../../souscription/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, F } from '../../ui/theme';
import { BoutonPilule, CarreIcone, CarreVoiture, EcranCarte, estVehiculeMoto, nomCourt, Plaque, V3 } from '../../ui/v3';

/** Mon véhicule (maquette V3 « fiche du véhicule ») : assurance, visite technique, caractéristiques. */
export default function FicheObjet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const { recommencer, modifier } = useSimulation();
  const [objet, setObjet] = useState<Objet | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/objets/{id}', { params: { path: { id } } }));
    if (r.ok) setObjet(r.donnees); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setErreur(r.panne.probleme.detail ?? 'Véhicule introuvable.');
  }, [api, id]);
  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!objet) return erreur ? <View style={{ flex: 1, padding: 24 }}><MessageErreur>{erreur}</MessageErreur></View> : <Chargement libelle="Chargement du véhicule" />;

  const jour = aujourdhui();
  const etat = etatAssurance(objet, jour);
  const visite = etatVisite(objet.finVisiteTechnique ?? null, jour);
  const a = objet.assurance;
  const t = TONS[etat.ton];
  const assurer = () => { recommencer(); modifier(reponsesDepuisObjet(objet)); router.push('/simulation/vehicule'); };

  const pied = (
    <>
      <BoutonPilule testID="modifier" libelle="MODIFIER" icone="crayon" ton="gris" surAppui={() => router.push({ pathname: '/objets/ajout', params: { id: objet.id } })} />
      <BoutonPilule testID="assurer" libelle={a ? 'RENOUVELER' : 'ASSURER'} icone={a ? 'recharger' : 'bouclier'} flex={1.3} surAppui={assurer} />
    </>
  );

  return (
    <EcranCarte titre="Mon véhicule" surRetour={retour} surFermer={accueil} pied={pied}>
      <View style={s.resume}>
        <CarreVoiture taille={72} moto={estVehiculeMoto(objet.vehicule)} />
        <View><Plaque numero={objet.immatriculation} grand /></View>
        <Texte accessibilityRole="header" style={{ fontSize: 15, fontFamily: F.gras }}>{description(objet)}</Texte>
      </View>

      {a ? (
        <Encadre ton={etat.ton} icone="bouclier" titre={etat.ton === 'jaune' ? 'Bientôt fini' : 'Assuré'}
          detail={`${nomCourt(a.compagnie.nom)} ${nomFormule(a.garanties)} · ${a.dateDebut > jour ? `à partir du ${dateCourte(a.dateDebut)}` : `jusqu'au ${dateCourte(a.dateFin)}`}`}>
          {a.attestationDisponible && (
            <Pressable testID="voir-attestation" accessibilityRole="button" onPress={() => router.push(`/contrats/${a.contratId}/attestation`)}
              style={[s.bouton, { borderColor: t.bord }]}>
              <Icone nom="qr" taille={20} couleur={t.texte} epaisseur={2} />
              <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: t.texte }}>Voir l'attestation</Texte>
            </Pressable>
          )}
          <Pressable testID="voir-contrat" accessibilityRole="button" onPress={() => router.push(`/contrats/${a.contratId}`)} style={s.lien}>
            <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: t.texte }}>Voir le contrat</Texte>
          </Pressable>
        </Encadre>
      ) : (
        <Encadre ton="rouge" icone="bouclierVide" titre="Pas assuré" detail="Aucune assurance en cours pour ce véhicule." />
      )}

      {visite && <Encadre ton={visite.ton} icone="calendrier" titre="Visite technique" detail={visite.detail} />}

      {caracteristiques(objet).map((l) => (
        <View key={l.libelle} style={s.ligne}>
          <CarreIcone icone={l.icone} taille={36} />
          <Texte style={{ flex: 1, fontSize: 13, color: C.gris }}>{l.libelle}</Texte>
          <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>{l.valeur}</Texte>
        </View>
      ))}
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  resume: { alignItems: 'center', gap: 10, padding: 18, borderRadius: 20, backgroundColor: V3.lavande },
  bouton: { height: 46, borderRadius: 14, borderWidth: 1.5, backgroundColor: C.blanc, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  lien: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: C.ligne },
});
