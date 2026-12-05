import { accueil, retour } from '../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { appeler, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui } from '../../simulation/offres';
import { demandeDevis, erreurIdentifiant, garantiesChoisies, identifiantRepris, immatriculationValide, normaliserImmatriculation, typeIdentifiant } from '../../souscription/outils';
import { ChoixIdentifiant, formaterIdentifiant, IDENTIFIANT } from '../../ui/Identifiant';
import { EcranPanne } from '../../ui/EcranPanne';
import { Texte } from '../../ui/composants';
import { Champ, Chargement, stylesSaisie } from '../../ui/souscription';
import { BoutonPilule, CarreVoiture, EcranCarte, Note, V3 } from '../../ui/v3';
import { C, ECHELLE_MAX, F } from '../../ui/theme';
import { useJournal } from '../../suivi/ContexteJournal';

/**
 * Création du devis après « Choisir » une offre. L'immatriculation, facultative pour simuler,
 * est demandée ici si elle manque (M5) : elle sert au contrôle de double assurance (P5).
 */
export default function NouveauDevis() {
  const { compagnie } = useLocalSearchParams<{ compagnie: string }>();
  const api = useApi();
  const noter = useJournal();
  const { reponses: r, modifier, oublierBrouillon } = useSimulation();
  const [type, setType] = useState(() => typeIdentifiant(r.immatriculation));
  const [immat, setImmat] = useState(() => identifiantRepris(r.immatriculation));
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
      noter('devis_cree', { compagnie, origine: 'simulation' });
      oublierBrouillon(); // le devis est enregistré : il se retrouve dans « Mes simulations »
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
  }, [api, compagnie, modifier, noter, oublierBrouillon, r]);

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
        <CarreVoiture taille={52} moto={r.categorie === 5} />
        <Texte accessibilityRole="header" style={{ flex: 1, fontSize: 20, fontFamily: F.tresGras, color: V3.bleu }}>{type === 'plaque' ? 'Quelle est la plaque du véhicule ?' : 'Quel est le numéro de châssis ?'}</Texte>
      </View>
      <ChoixIdentifiant type={type} surChoix={(t) => { if (t !== type) { setType(t); setImmat(''); setErreur(null); } }} />
      <Champ libelle={IDENTIFIANT[type].libelle} erreur={erreur ?? (immat.length >= IDENTIFIANT[type].longueur && !valide ? erreurIdentifiant(type, immat) : null)}>
        <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="immatriculation" accessibilityLabel={IDENTIFIANT[type].libelle} value={immat} autoCapitalize="characters"
          autoCorrect={false} maxLength={IDENTIFIANT[type].longueur} placeholder={IDENTIFIANT[type].exemple} placeholderTextColor="#9A9DA6"
          onChangeText={(t) => { setImmat(formaterIdentifiant(type, t)); setErreur(null); }} style={stylesSaisie.saisie} />
      </Champ>
      <Texte style={{ fontSize: 12, color: C.gris, marginTop: -8 }}>{IDENTIFIANT[type].aide}</Texte>
      <Note icone="bouclier">Elle figure sur l'attestation et évite d'assurer deux fois le même véhicule.</Note>
    </EcranCarte>
  );
}
