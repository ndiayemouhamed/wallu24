import { accueil, retour } from '../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { appeler, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui } from '../../simulation/offres';
import { demandeDevis, garantiesChoisies, immatriculationValide, normaliserImmatriculation } from '../../souscription/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Texte } from '../../ui/composants';
import { Champ, Chargement, stylesSaisie } from '../../ui/souscription';
import { BoutonPilule, CarreVoiture, EcranCarte, Note, V3 } from '../../ui/v3';
import { F } from '../../ui/theme';

/**
 * Création du devis après « Choisir » une offre. L'immatriculation, facultative pour simuler,
 * est demandée ici si elle manque (M5) : elle sert au contrôle de double assurance (P5).
 */
export default function NouveauDevis() {
  const { compagnie } = useLocalSearchParams<{ compagnie: string }>();
  const api = useApi();
  const { reponses: r, modifier } = useSimulation();
  const [immat, setImmat] = useState(r.immatriculation);
  const [erreur, setErreur] = useState<string | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const auto = useRef(immatriculationValide(r.immatriculation));

  const creer = useCallback(async (plaque: string) => {
    setEnvoi(true);
    setErreur(null);
    const dateDebut = r.dateDebut ?? ajouterJours(aujourdhui(), 1);
    const res = await appeler(() => api.POST('/souscriptions/devis', {
      body: demandeDevis(r, garantiesChoisies(r), r.dureeMois, dateDebut, compagnie, plaque),
    }));
    setEnvoi(false);
    if (res.ok) {
      modifier({ immatriculation: normaliserImmatriculation(plaque) });
      router.replace(`/souscription/devis/${res.donnees.id}`);
    } else if (res.panne.type === 'saisie') {
      auto.current = false;
      const p = res.panne.probleme;
      setErreur(p.code === 'VEHICULE_DEJA_ASSURE' ? 'Ce véhicule est déjà assuré sur cette période.' : (p.erreurs?.[0]?.message ? `${p.detail ?? ''} (${p.erreurs[0].message})` : p.detail ?? 'Une réponse est à vérifier.'));
    } else {
      auto.current = false;
      setPanne(res.panne);
    }
  }, [api, compagnie, modifier, r]);

  useEffect(() => { if (auto.current) creer(r.immatriculation); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (panne) return <EcranPanne panne={panne} surReessayer={() => { setPanne(null); creer(immat); }} surRevenir={retour} />;
  if (auto.current) return <Chargement libelle="Préparation de votre devis" />;

  const valide = immatriculationValide(immat);
  const pied = (
    <>
      <BoutonPilule libelle="RETOUR" icone="retour" ton="gris" surAppui={retour} />
      <BoutonPilule testID="voir-devis" libelle={envoi ? 'UN INSTANT…' : 'VOIR MON DEVIS'} icone="fleche" flex={1.3} desactive={!valide || envoi} surAppui={() => creer(immat)} />
    </>
  );
  return (
    <EcranCarte titre="Votre devis" surRetour={retour} surFermer={accueil} pied={pied} gap={16}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <CarreVoiture taille={52} />
        <Texte accessibilityRole="header" style={{ flex: 1, fontSize: 20, fontFamily: F.tresGras, color: V3.bleu }}>Quelle est la plaque du véhicule ?</Texte>
      </View>
      <Champ libelle="N° d'immatriculation ou de châssis" erreur={erreur}>
        <TextInput testID="immatriculation" accessibilityLabel="Numéro d'immatriculation ou de châssis" value={immat} autoCapitalize="characters"
          autoCorrect={false} maxLength={30} placeholder="DK-1234-AB" placeholderTextColor="#9A9DA6"
          onChangeText={(t) => { setImmat(t.toUpperCase()); setErreur(null); }} style={stylesSaisie.saisie} />
      </Champ>
      <Note icone="bouclier">Elle figure sur l'attestation et évite d'assurer deux fois le même véhicule.</Note>
    </EcranCarte>
  );
}
