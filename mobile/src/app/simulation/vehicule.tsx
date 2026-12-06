import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { aVerifier, type CarteGriseLue } from '../../simulation/carteGrise';
import { categorie as categorieConnue } from '../../simulation/categories';
import { useSimulation } from '../../simulation/ContexteSimulation';
import {
  bornerCv, bornerPlaces, CARBURANTS, CATEGORIE_MOTO, CV_MAX, CV_MIN, ENGINS, formaterSaisie, nombreErreurs, PLACES_MAX, PLACES_MIN,
  libelleCarburant, USAGES, verifierMoto, verifierVehicule, type ErreursVehicule, type Reponses,
} from '../../simulation/regles';
import { typeIdentifiant } from '../../souscription/outils';
import { useJournal } from '../../suivi/ContexteJournal';
import { ChoixIdentifiant, formaterIdentifiant, IDENTIFIANT } from '../../ui/Identifiant';
import { Icone, TRACES } from '../../ui/Icone';
import { Illustration } from '../../ui/Illustrations';
import { BarreEtapes, BoutonPrincipal, MessageErreur, Morceaux, Pied, Texte, TitreSection, Tuile } from '../../ui/composants';
import { C, ECHELLE_MAX, F } from '../../ui/theme';

function Pompe({ goutte, taille = 44 }: { goutte: string; taille?: number }) {
  return (
    <View style={{ width: taille, height: taille }}>
      <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none"><Path d={TRACES.pompe} stroke={C.bleu} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>
      <View style={[s.goutte, { backgroundColor: goutte }]} />
    </View>
  );
}
function IconeCarburant({ code }: { code: (typeof CARBURANTS)[number]['code'] }) {
  if (code === 'ELECTRIQUE') return <Icone nom="eclair" taille={44} couleur="#0B7A9B" epaisseur={1.6} />;
  if (code === 'HYBRIDE') return <View style={{ flexDirection: 'row' }}><Pompe goutte="#2E9E44" taille={34} /><Icone nom="eclair" taille={30} couleur="#0B7A9B" epaisseur={1.7} /></View>;
  return <Pompe goutte={CARBURANTS.find((c) => c.code === code)!.goutte!} />;
}

/** Bouton − / valeur / + (puissance, places). */
function Compteur({ id, valeur, unite, min, max, surChangement }: { id: string; valeur: number; unite: string; min: number; max: number; surChangement: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable testID={`${id}-moins`} accessibilityRole="button" accessibilityLabel="Moins" disabled={valeur <= min} onPress={() => surChangement(valeur - 1)} style={[s.pas, valeur <= min && { opacity: 0.4 }]}>
        <Texte style={s.pasTexte}>−</Texte>
      </Pressable>
      <Texte testID={id} accessibilityLiveRegion="polite" accessibilityLabel={`${valeur} ${unite}`} style={s.compte}>{valeur}</Texte>
      <Pressable testID={`${id}-plus`} accessibilityRole="button" accessibilityLabel="Plus" disabled={valeur >= max} onPress={() => surChangement(valeur + 1)} style={[s.pas, valeur >= max && { opacity: 0.4 }]}>
        <Texte style={s.pasTexte}>+</Texte>
      </Pressable>
    </View>
  );
}

/** Champ de saisie V3 : grand, fond doux, encadré en rouge quand il est à corriger. */
function Champ({ id, libelle, aide, erreur, suffixe, children }: { id: string; libelle: string; aide?: string; erreur?: string; suffixe?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{libelle}</Texte>
      <View style={[s.champ, !!erreur && s.champErreur]} nativeID={id}>
        {children}
        {suffixe && <Texte style={{ fontSize: 15, fontFamily: F.gras, color: C.gris }}>{suffixe}</Texte>}
      </View>
      {erreur ? <MessageErreur>{erreur}</MessageErreur> : aide ? <Texte style={{ fontSize: 12, color: C.gris }}>{aide}</Texte> : null}
    </View>
  );
}

/** Après la lecture de la carte grise : rappel de vérifier, et les champs lus avec un doute. */
function BandeauCarteGrise() {
  const { reponses, carteGrise } = useSimulation();
  const lue = carteGrise?.lue;
  if (!lue) return null;
  const doute = aVerifier(lue, reponses);
  return (
    <View testID="bandeau-carte-grise" accessibilityRole="summary" style={s.lu}>
      <Icone nom="coche" taille={24} couleur={C.vert} epaisseur={2.6} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texte style={{ fontSize: 15, fontFamily: F.tresGras, color: C.vert }}>Lu sur votre carte grise</Texte>
        <Texte style={{ fontSize: 13, lineHeight: 18, color: C.encre }}>{doute ? `Vérifiez surtout : ${doute}.` : 'Vérifiez les réponses, puis voyez les prix.'}</Texte>
      </View>
    </View>
  );
}

/** Marque et modèle : facultatifs, sans effet sur le prix ; préremplis par la lecture de la carte grise. */
function ChampMarque({ valeur, surChangement }: { valeur: string; surChangement: (v: string) => void }) {
  return (
    <Champ id="marque" libelle="Marque et modèle" aide="Facultatif.">
      <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="marque" accessibilityLabel="Marque et modèle, facultatif" autoCapitalize="words" autoCorrect={false}
        maxLength={50} placeholder="Toyota Corolla" placeholderTextColor="#9A9DA6" value={valeur} onChangeText={surChangement} style={s.champTexte} />
    </Champ>
  );
}

/** Étape 1 sur 3 : la voiture, ou la moto en catégorie 5. */
export default function Vehicule() {
  const { reponses } = useSimulation();
  return reponses.categorie === CATEGORIE_MOTO ? <VehiculeMoto /> : <VehiculeVoiture />;
}

/** Ligne du résumé : libellé, valeur lue, badge « À vérifier » si la lecture a un doute ou n'a rien trouvé. */
function LigneLue({ libelle, valeur, doute, testID, plaque, facultatif }: { libelle: string; valeur: string; doute: boolean; testID: string; plaque?: boolean; facultatif?: boolean }) {
  const vide = facultatif ? '—' : 'À compléter';
  return (
    <View testID={testID} accessible accessibilityLabel={`${libelle} : ${valeur || (facultatif ? 'non lue' : 'à compléter')}${doute ? ', à vérifier' : ''}`} style={[s.ligneLue, doute && s.ligneDoute]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, flexWrap: 'wrap' }}>
        <Texte style={{ fontSize: 14, color: C.gris }}>{libelle}</Texte>
        {doute && <View style={s.badgeDoute}><Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: '#8A5A00' }}>À VÉRIFIER</Texte></View>}
      </View>
      {plaque && valeur
        ? <Morceaux parties={valeur.split(/[\s-]+/)} separateur={"\u00a0"} style={{ fontSize: 16, fontFamily: F.tresGras, color: C.encre }} />
        : <Texte style={{ flexShrink: 1, minWidth: 0, textAlign: 'right', fontSize: 16, fontFamily: F.tresGras, color: valeur ? C.encre : C.gris }}>{valeur || vide}</Texte>}
    </View>
  );
}

/** Résumé de ce qui a été lu sur la carte grise, puis les deux réponses absentes de la carte : usage et remorque. */
function ResumeVoiture({ lue, r, changer, surModifier, surValider }: {
  lue: CarteGriseLue; r: Reponses; changer: (c: Partial<Reponses>) => void; surModifier: () => void; surValider: () => void;
}) {
  const douteux = (champ: keyof CarteGriseLue) => lue.aVerifier.includes(champ) || lue[champ] === null || lue[champ] === undefined;
  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={1} libelle="Étape 1 sur 3 : votre véhicule" surRetour={() => router.back()} />
      <ScrollView contentContainerStyle={s.contenu}>
        <View style={{ gap: 6 }}>
          <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Vérifiez votre voiture</Texte>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icone nom="coche" taille={20} couleur={C.vert} epaisseur={2.6} />
            <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: C.vert }}>Lu sur votre carte grise</Texte>
          </View>
        </View>
        <View testID="resume-lu" style={s.resumeLu}>
          <LigneLue testID="lu-immatriculation" libelle="Immatriculation" plaque facultatif valeur={r.immatriculation} doute={douteux('immatriculation')} />
          <LigneLue testID="lu-marque" libelle="Marque" facultatif valeur={r.marque} doute={lue.aVerifier.includes('marque') || lue.aVerifier.includes('modele')} />
          <LigneLue testID="lu-annee" libelle="Année" valeur={r.annee} doute={douteux('datePremiereMiseEnCirculation')} />
          <LigneLue testID="lu-carburant" libelle="Carburant" valeur={r.carburant ? libelleCarburant(r) : ''} doute={douteux('energie')} />
          <LigneLue testID="lu-puissance" libelle="Puissance" valeur={`${r.cv} CV`} doute={douteux('puissanceCv')} />
          <LigneLue testID="lu-places" libelle="Places" valeur={String(r.places)} doute={douteux('places')} />
          <Pressable testID="modifier-lu" accessibilityRole="button" accessibilityLabel="Une erreur ? Modifier" onPress={surModifier} style={s.modifier}>
            <Icone nom="crayon" taille={18} couleur={C.bleu} epaisseur={2.2} />
            <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: C.bleu }}>Une erreur ? Modifier</Texte>
          </Pressable>
        </View>

        <TitreSection icone="personne">Usage de la voiture</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Usage de la voiture" style={s.rangee}>
          {USAGES.map((u) => (
            <Tuile key={u.code} testID={`usage-${u.code}`} libelle={u.libelle} choisie={r.usage === u.code} surAppui={() => changer({ usage: u.code })}>
              {u.code === 'PERSONNEL' ? <Illustration nom="famille" taille={56} /> : <View style={{ height: 56, justifyContent: 'center' }}><Icone nom="mallette" taille={44} couleur={C.bleu} epaisseur={1.6} /></View>}
            </Tuile>
          ))}
        </View>

        <TitreSection icone="remorque">Remorque</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Remorque" style={s.rangee}>
          <Tuile testID="remorque-non" libelle="Sans remorque" choisie={!r.remorque} surAppui={() => changer({ remorque: false })}><Icone nom="sansRemorque" taille={40} couleur={C.bleu} epaisseur={1.6} /></Tuile>
          <Tuile testID="remorque-oui" libelle="Avec remorque" choisie={r.remorque} surAppui={() => changer({ remorque: true })}><Icone nom="remorque" taille={40} couleur={C.bleu} epaisseur={1.6} /></Tuile>
        </View>
      </ScrollView>
      <Pied><BoutonPrincipal testID="c-est-correct" libelle="C'est correct" icone="fleche" surAppui={surValider} /></Pied>
    </View>
  );
}

/**
 * Étape 1 sur 3 : la voiture. Après la lecture de la carte grise, un résumé à valider (décision du
 * 06/12/2026, maquette Mobile-V7-Verifier) ; « Modifier », une réponse à corriger ou la saisie à la
 * main ouvrent le formulaire complet (V3 illustrée, champs du Figma H05). La valeur de la voiture
 * n'est plus demandée ici : seulement si la formule en a besoin (écran « Valeur de la voiture »).
 */
function VehiculeVoiture() {
  const { reponses: r, modifier, carteGrise } = useSimulation();
  const noter = useJournal();
  const [erreurs, setErreurs] = useState<ErreursVehicule>({});
  const [formulaire, setFormulaire] = useState(() => !carteGrise?.lue);
  // Entonnoir (back office) : début de la saisie, pour mesurer les abandons avant le premier prix.
  // Un véhicule déjà rempli à l'ouverture vient d'un renouvellement ou d'une reprise.
  useEffect(() => { noter('simulation_commencee', { categorie: r.categorie, prerempli: r.carburant !== null }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [identifiant, setIdentifiant] = useState(() => typeIdentifiant(r.immatriculation));
  const defilement = useRef<ScrollViewInstance>(null);
  const categorie = categorieConnue(r.categorie);
  const n = nombreErreurs(erreurs);

  const changer = (c: Partial<Reponses>) => {
    modifier(c);
    setErreurs((e) => {
      const suite = { ...e };
      for (const k of Object.keys(c)) delete suite[k as keyof ErreursVehicule];
      if ('carburant' in c) delete suite.moteurHybride;
      return suite;
    });
  };
  const voirLesPrix = () => {
    const e = verifierVehicule(r);
    setErreurs(e);
    if (nombreErreurs(e)) { setFormulaire(true); defilement.current?.scrollTo({ y: 0, animated: true }); return; }
    noter('vehicule_renseigne', { categorie: r.categorie, carburant: r.carburant, resume: !formulaire });
    router.push('/simulation/formules');
  };

  if (!formulaire && carteGrise?.lue) {
    return <ResumeVoiture lue={carteGrise.lue} r={r} changer={changer} surModifier={() => setFormulaire(true)} surValider={voirLesPrix} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={1} libelle="Étape 1 sur 3 : votre véhicule" surRetour={() => router.back()} />
      <ScrollView ref={defilement} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        {n > 0 && (
          <View accessibilityRole="alert" style={s.bandeau}>
            <View style={s.bandeauIcone}><Icone nom="exclamation" taille={24} couleur={C.blanc} epaisseur={3} /></View>
            <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: C.rouge }}>{n === 1 ? '1 réponse à corriger' : `${n} réponses à corriger`}</Texte>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={s.grandPicto}><Icone nom="auto" taille={38} couleur={C.blanc} epaisseur={1.7} /></View>
          <View style={{ gap: 2, flex: 1 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Votre voiture</Texte>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Texte style={{ fontSize: 14, color: C.gris }}>{categorie.titre} · </Texte>
              <Pressable accessibilityRole="link" accessibilityLabel="Changer de catégorie" onPress={() => router.back()} hitSlop={10}>
                <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>changer</Texte>
              </Pressable>
            </View>
          </View>
        </View>

        <BandeauCarteGrise />
        <TitreSection icone="personne">Usage principal</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Usage principal" style={s.rangee}>
          {USAGES.map((u) => (
            <Tuile key={u.code} testID={`usage-${u.code}`} libelle={u.libelle} choisie={r.usage === u.code} surAppui={() => changer({ usage: u.code })}>
              {u.code === 'PERSONNEL' ? <Illustration nom="famille" taille={64} /> : <View style={{ height: 64, justifyContent: 'center' }}><Icone nom="mallette" taille={48} couleur={C.bleu} epaisseur={1.6} /></View>}
              <Texte style={{ fontSize: 12, color: C.gris }}>{u.aideVoiture}</Texte>
            </Tuile>
          ))}
        </View>

        <TitreSection icone="auto">La voiture</TitreSection>
        <ChoixIdentifiant type={identifiant} surChoix={(t) => { if (t !== identifiant) { setIdentifiant(t); changer({ immatriculation: '' }); } }} />
        <Champ id="immat" libelle={IDENTIFIANT[identifiant].libelle} aide={`Facultatif : utile pour l'attestation. ${IDENTIFIANT[identifiant].aide}`}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="immatriculation" accessibilityLabel={`${IDENTIFIANT[identifiant].libelle}, facultatif`} autoCapitalize="characters" autoCorrect={false}
            maxLength={IDENTIFIANT[identifiant].longueur} placeholder={IDENTIFIANT[identifiant].exemple} placeholderTextColor="#9A9DA6"
            value={formaterIdentifiant(identifiant, r.immatriculation)} onChangeText={(t) => changer({ immatriculation: formaterIdentifiant(identifiant, t) })} style={s.champTexte} />
        </Champ>
        <Champ id="annee" libelle="Année du véhicule *" erreur={erreurs.annee} aide="Sur la carte grise : date de première mise en circulation.">
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="annee" accessibilityLabel="Année du véhicule" inputMode="numeric" keyboardType="number-pad" maxLength={4} placeholder="2018" placeholderTextColor="#9A9DA6"
            value={r.annee} onChangeText={(t) => changer({ annee: t.replace(/\D/g, '').slice(0, 4) })} style={s.champTexte} />
          <Icone nom="calendrier" taille={22} couleur={C.gris} epaisseur={2} />
        </Champ>
        <ChampMarque valeur={r.marque} surChangement={(t) => changer({ marque: t })} />
        <View style={{ gap: 6 }}>
          <Texte style={{ fontSize: 14, fontFamily: F.gras }}>Nombre de places assises *</Texte>
          <Compteur id="places" valeur={r.places} unite="places" min={PLACES_MIN} max={PLACES_MAX} surChangement={(p) => changer({ places: bornerPlaces(p) })} />
        </View>

        <TitreSection icone="pompe">Carburant</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Carburant" style={[s.grille, erreurs.carburant && s.groupeErreur]}>
          {[CARBURANTS.slice(0, 2), CARBURANTS.slice(2)].map((rangee, i) => (
            <View key={i} style={s.rangee}>
              {rangee.map((c) => (
                <Tuile key={c.code} testID={`carburant-${c.code}`} libelle={c.libelle} choisie={r.carburant === c.code} erreur={!!erreurs.carburant}
                  surAppui={() => changer({ carburant: c.code, ...(c.code === 'HYBRIDE' ? {} : { moteurHybride: null }) })}>
                  <IconeCarburant code={c.code} />
                </Tuile>
              ))}
            </View>
          ))}
        </View>
        {erreurs.carburant && <MessageErreur>{erreurs.carburant}</MessageErreur>}
        {r.carburant === 'HYBRIDE' && (
          <View style={[s.encart, erreurs.moteurHybride && { borderWidth: 2, borderColor: C.rouge }]}>
            <Texte style={{ fontSize: 14, fontFamily: F.gras }}>Le moteur de votre hybride *</Texte>
            <View accessibilityRole="radiogroup" accessibilityLabel="Moteur de la voiture hybride" style={s.rangee}>
              {(['ESSENCE', 'DIESEL'] as const).map((m) => (
                <Pressable key={m} testID={`moteur-${m}`} accessibilityRole="radio" accessibilityState={{ checked: r.moteurHybride === m }}
                  onPress={() => changer({ moteurHybride: m })} style={[s.puce, r.moteurHybride === m && s.puceChoisie]}>
                  <Pompe goutte={m === 'ESSENCE' ? '#2E9E44' : '#1A1E1D'} taille={28} />
                  <Texte style={{ fontFamily: F.gras, fontSize: 15, color: r.moteurHybride === m ? C.blanc : C.encre }}>{m === 'ESSENCE' ? 'Essence' : 'Gazole'}</Texte>
                </Pressable>
              ))}
            </View>
            {erreurs.moteurHybride && <MessageErreur>{erreurs.moteurHybride}</MessageErreur>}
          </View>
        )}

        <TitreSection icone="eclair">Puissance (CV)</TitreSection>
        <Compteur id="cv" valeur={r.cv} unite="chevaux" min={CV_MIN} max={CV_MAX} surChangement={(cv) => changer({ cv: bornerCv(cv) })} />
        <View style={s.carteGrise} accessible accessibilityLabel="Sur la carte grise, ligne Puissance fiscale, le nombre avant CV.">
          <View style={s.carteGriseDessin}>
            <View style={[s.trait, { width: '70%' }]} /><View style={[s.trait, { width: '90%' }]} />
            <View style={{ height: 9, borderRadius: 3, backgroundColor: C.orange }} /><View style={[s.trait, { width: '60%' }]} />
          </View>
          <Texte style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>
            Sur la carte grise : ligne <Texte style={{ fontSize: 13, fontFamily: F.gras }}>« Puissance fiscale »</Texte>, le nombre avant <Texte style={{ fontSize: 13, fontFamily: F.gras }}>CV</Texte>.
          </Texte>
        </View>

        <TitreSection icone="remorque">Remorque</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Remorque" style={s.rangee}>
          <Tuile testID="remorque-oui" libelle="Avec remorque" choisie={r.remorque} surAppui={() => changer({ remorque: true })}><Icone nom="remorque" taille={44} couleur={C.bleu} epaisseur={1.6} /></Tuile>
          <Tuile testID="remorque-non" libelle="Sans remorque" choisie={!r.remorque} surAppui={() => changer({ remorque: false })}><Icone nom="sansRemorque" taille={44} couleur={C.bleu} epaisseur={1.6} /></Tuile>
        </View>
      </ScrollView>
      <Pied><BoutonPrincipal testID="voir-prix" libelle="Voir les prix" icone="billet" surAppui={voirLesPrix} /></Pied>
    </View>
  );
}

/** Bandeau « n réponses à corriger » (V3). */
function BandeauErreurs({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <View accessibilityRole="alert" style={s.bandeau}>
      <View style={s.bandeauIcone}><Icone nom="exclamation" taille={24} couleur={C.blanc} epaisseur={3} /></View>
      <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: C.rouge }}>{n === 1 ? '1 réponse à corriger' : `${n} réponses à corriger`}</Texte>
    </View>
  );
}

/**
 * Étape 1 sur 3 : la moto (catégorie 5). Inspiré du parcours Wave : cylindrée, moto ou triporteur,
 * usage ; la RC dépend de l'engin et de la cylindrée. La valeur ne sert qu'au vol et à l'incendie.
 */
function VehiculeMoto() {
  const { reponses: r, modifier } = useSimulation();
  const noter = useJournal();
  const [erreurs, setErreurs] = useState<ErreursVehicule>({});
  useEffect(() => { noter('simulation_commencee', { categorie: r.categorie, prerempli: r.cylindree !== '' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [identifiant, setIdentifiant] = useState(() => typeIdentifiant(r.immatriculation));
  const defilement = useRef<ScrollViewInstance>(null);
  const n = nombreErreurs(erreurs);

  const changer = (c: Partial<Reponses>) => {
    modifier(c);
    setErreurs((e) => {
      const suite = { ...e };
      for (const k of Object.keys(c)) delete suite[k as keyof ErreursVehicule];
      return suite;
    });
  };
  const voirLesPrix = () => {
    const e = verifierMoto(r);
    setErreurs(e);
    if (nombreErreurs(e)) { defilement.current?.scrollTo({ y: 0, animated: true }); return; }
    noter('vehicule_renseigne', { categorie: r.categorie, engin: r.engin });
    router.push('/simulation/formules');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <BarreEtapes etape={1} libelle="Étape 1 sur 3 : votre moto" surRetour={() => router.back()} />
      <ScrollView ref={defilement} contentContainerStyle={s.contenu} keyboardShouldPersistTaps="handled">
        <BandeauErreurs n={n} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={s.grandPicto}><Icone nom="moto" taille={38} couleur={C.blanc} epaisseur={1.7} /></View>
          <View style={{ gap: 2, flex: 1 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Votre moto</Texte>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Texte style={{ fontSize: 14, color: C.gris }}>Moto · </Texte>
              <Pressable accessibilityRole="link" accessibilityLabel="Changer de catégorie" onPress={() => router.back()} hitSlop={10}>
                <Texte style={{ fontSize: 14, fontFamily: F.gras, color: C.bleu, textDecorationLine: 'underline' }}>changer</Texte>
              </Pressable>
            </View>
          </View>
        </View>

        <BandeauCarteGrise />
        <TitreSection icone="moto">Moto ou triporteur ?</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Moto ou triporteur" style={s.rangee}>
          {ENGINS.map((e) => (
            <Tuile key={e.code} testID={`engin-${e.code}`} libelle={e.libelle} choisie={r.engin === e.code} surAppui={() => changer({ engin: e.code })}>
              <Illustration nom={e.code === 'MOTO' ? 'moto' : 'triporteur'} taille={72} />
              <Texte style={{ fontSize: 12, color: C.gris }}>{e.aide}</Texte>
            </Tuile>
          ))}
        </View>

        <TitreSection icone="carteGrise">Cylindrée</TitreSection>
        <Champ id="cylindree" libelle="Cylindrée *" erreur={erreurs.cylindree} suffixe="cm³">
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="cylindree" accessibilityLabel="Cylindrée en centimètres cubes" inputMode="numeric" keyboardType="number-pad" maxLength={4}
            placeholder="125" placeholderTextColor="#9A9DA6" value={r.cylindree}
            onChangeText={(t) => changer({ cylindree: t.replace(/\D/g, '').replace(/^0+/, '').slice(0, 4) })} style={s.champMontant} />
        </Champ>
        <View accessibilityRole="radiogroup" accessibilityLabel="Cylindrées courantes" style={s.rangee}>
          {['50', '125', '150', '200'].map((cc) => (
            <Pressable key={cc} testID={`cylindree-${cc}`} accessibilityRole="radio" accessibilityState={{ checked: r.cylindree === cc }}
              accessibilityLabel={`${cc} centimètres cubes`} onPress={() => changer({ cylindree: cc })} style={[s.puce, r.cylindree === cc && s.puceChoisie]}>
              <Texte style={{ fontFamily: F.gras, fontSize: 15, color: r.cylindree === cc ? C.blanc : C.encre }}>{cc}</Texte>
            </Pressable>
          ))}
        </View>
        <View style={s.carteGrise} accessible accessibilityLabel="Sur la carte grise, ligne Cylindrée, le nombre en centimètres cubes.">
          <View style={s.carteGriseDessin}>
            <View style={[s.trait, { width: '70%' }]} /><View style={[s.trait, { width: '90%' }]} />
            <View style={{ height: 9, borderRadius: 3, backgroundColor: C.orange }} /><View style={[s.trait, { width: '60%' }]} />
          </View>
          <Texte style={{ flex: 1, fontSize: 13, lineHeight: 19 }}>
            Sur la carte grise : ligne <Texte style={{ fontSize: 13, fontFamily: F.gras }}>« Cylindrée »</Texte>, en <Texte style={{ fontSize: 13, fontFamily: F.gras }}>cm³</Texte>.
          </Texte>
        </View>

        <TitreSection icone="personne">Usage principal</TitreSection>
        <View accessibilityRole="radiogroup" accessibilityLabel="Usage principal" style={s.rangee}>
          {USAGES.map((u) => (
            <Tuile key={u.code} testID={`usage-${u.code}`} libelle={u.libelle} choisie={r.usage === u.code} surAppui={() => changer({ usage: u.code })}>
              <Illustration nom={u.code === 'PERSONNEL' ? 'famille' : 'livraison'} taille={64} />
              <Texte style={{ fontSize: 12, color: C.gris }}>{u.aide}</Texte>
            </Tuile>
          ))}
        </View>

        <TitreSection icone="moto">La moto</TitreSection>
        <ChoixIdentifiant type={identifiant} surChoix={(t) => { if (t !== identifiant) { setIdentifiant(t); changer({ immatriculation: '' }); } }} />
        <Champ id="immat" libelle={IDENTIFIANT[identifiant].libelle} aide={`Facultatif : utile pour l'attestation. ${IDENTIFIANT[identifiant].aide}`}>
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="immatriculation" accessibilityLabel={`${IDENTIFIANT[identifiant].libelle}, facultatif`} autoCapitalize="characters" autoCorrect={false}
            maxLength={IDENTIFIANT[identifiant].longueur} placeholder={IDENTIFIANT[identifiant].exemple} placeholderTextColor="#9A9DA6"
            value={formaterIdentifiant(identifiant, r.immatriculation)} onChangeText={(t) => changer({ immatriculation: formaterIdentifiant(identifiant, t) })} style={s.champTexte} />
        </Champ>
        <Champ id="annee" libelle="Année de la moto *" erreur={erreurs.annee} aide="Sur la carte grise : date de première mise en circulation.">
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="annee" accessibilityLabel="Année de la moto" inputMode="numeric" keyboardType="number-pad" maxLength={4} placeholder="2021" placeholderTextColor="#9A9DA6"
            value={r.annee} onChangeText={(t) => changer({ annee: t.replace(/\D/g, '').slice(0, 4) })} style={s.champTexte} />
          <Icone nom="calendrier" taille={22} couleur={C.gris} epaisseur={2} />
        </Champ>
        <ChampMarque valeur={r.marque} surChangement={(t) => changer({ marque: t })} />
        <Champ id="valeur-declaree" libelle="Valeur de la moto" erreur={erreurs.valeurDeclaree} aide="Facultatif : seulement pour assurer le vol et l'incendie." suffixe="F CFA">
          <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="valeur-declaree" accessibilityLabel="Valeur de la moto en francs CFA, facultatif" inputMode="numeric" keyboardType="number-pad" placeholder="0" placeholderTextColor="#9A9DA6"
            value={r.valeurDeclaree} onChangeText={(t) => changer({ valeurDeclaree: formaterSaisie(t) })} style={s.champMontant} maxLength={14} />
        </Champ>
      </ScrollView>
      <Pied><BoutonPrincipal testID="voir-prix" libelle="Voir les prix" icone="billet" surAppui={voirLesPrix} /></Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 18 },
  bandeau: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: C.rougeFond },
  bandeauIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.rouge, alignItems: 'center', justifyContent: 'center' },
  grandPicto: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  grille: { gap: 10 },
  rangee: { flexDirection: 'row', gap: 10 },
  groupeErreur: { padding: 8, borderRadius: 18, borderWidth: 2, borderColor: C.rouge },
  goutte: { position: 'absolute', right: -2, bottom: 2, width: 16, height: 16, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomRightRadius: 8, transform: [{ rotate: '-45deg' }], borderWidth: 2, borderColor: C.blanc },
  encart: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: C.doux },
  puce: { flex: 1, minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  puceChoisie: { backgroundColor: C.bleu, borderColor: C.bleu },
  pas: { width: 60, height: 60, borderRadius: 18, backgroundColor: C.lavande, alignItems: 'center', justifyContent: 'center' },
  pasTexte: { fontSize: 30, fontFamily: F.tresGras, color: C.bleu },
  compte: { flex: 1, textAlign: 'center', fontSize: 34, fontFamily: F.tresGras, color: C.bleu },
  carteGrise: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.lavande },
  carteGriseDessin: { width: 96, height: 62, borderRadius: 8, backgroundColor: C.blanc, borderWidth: 1, borderColor: '#C9CCD8', padding: 6, gap: 4 },
  trait: { height: 5, borderRadius: 3, backgroundColor: '#D5D7DE' },
  resumeLu: { borderWidth: 1.5, borderColor: C.ligne, borderRadius: 20, paddingHorizontal: 16, paddingTop: 4, overflow: 'hidden' },
  ligneLue: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0F6', marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 8 },
  ligneDoute: { backgroundColor: '#FFF8F3' },
  badgeDoute: { height: 22, paddingHorizontal: 7, borderRadius: 11, backgroundColor: '#FFF4D6', justifyContent: 'center' },
  modifier: { minHeight: 50, marginHorizontal: -16, backgroundColor: '#F5F6FB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  lu: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#F6FFF2', borderWidth: 1, borderColor: '#BFE3AE' },
  champ: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.doux },
  champErreur: { backgroundColor: C.rougeChamp, borderWidth: 2, borderColor: C.rouge },
  champTexte: { flex: 1, minWidth: 0, fontSize: 18, fontFamily: F.gras, color: C.encre, paddingVertical: 12 },
  champMontant: { flex: 1, minWidth: 0, fontSize: 22, fontFamily: F.tresGras, color: C.encre, paddingVertical: 12 },
});
