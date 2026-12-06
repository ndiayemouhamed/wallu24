import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, type Branche, type Compagnie, type Contrat, type Moi } from '../api/client';
import { useApi } from '../api/ContexteApi';
import { useSession } from '../session/ContexteSession';
import { cheminsReprise, resumeBrouillon } from '../simulation/brouillon';
import { useSimulation } from '../simulation/ContexteSimulation';
import { aujourdhui, dateCourte } from '../simulation/offres';
import { formaterMontant } from '../simulation/regles';
import { bientotFini, echeance, partEcoulee, reponsesDepuisVehicule } from '../souscription/outils';
import { Icone, type NomIcone } from '../ui/Icone';
import { Texte } from '../ui/composants';
import { Logo } from '../ui/Logo';
import { C, F } from '../ui/theme';
import { Badge, nomCourt, Periode, Plaque, V3 } from '../ui/v3';

const FOND = '#F5F6FB';
const GRIS = '#5B5F6E';
const LIGNE = '#E2E5F0';

/**
 * Accueil V4 (canevas, rangée « Proposition V4 ») :
 * - sans compte : une seule action, simuler (mini-simulateur, 3 étapes, partenaires) ;
 * - avec compte : contrat en cours, nouvelle simulation, accès rapides.
 */
export default function Accueil() {
  const { etat } = useSession();
  if (etat.statut === 'chargement') {
    return <View style={[s.plein, { backgroundColor: V3.bleu, justifyContent: 'center' }]}><ActivityIndicator color={C.blanc} accessibilityLabel="Chargement" /></View>;
  }
  return etat.statut === 'connecte' ? <AccueilClient moi={etat.moi} /> : <AccueilInvite />;
}

/** Démarre une simulation : « voiture » saute le choix de la branche et de la catégorie. */
function useDemarrer() {
  const api = useApi();
  const { recommencer, modifier } = useSimulation();
  const [branches, setBranches] = useState<Branche[] | null>(null);
  useEffect(() => {
    appeler(() => api.GET('/branches')).then((r) => { if (r.ok) setBranches(r.donnees); });
  }, [api]);
  return {
    toutes: () => { recommencer(); router.push('/simulation/branche'); },
    /** @param cv puissance proposée sur la fiche du véhicule (mini-simulateur de l'accueil). */
    voiture: (cv?: number) => {
      recommencer();
      const auto = branches?.find((b) => b.type === 'AUTO');
      if (!auto) { router.push('/simulation/branche'); return; }
      modifier({ brancheId: auto.id, categorie: 1, ...(cv ? { cv } : {}) });
      router.push('/simulation/carte-grise');
    },
    /** Moto, scooter ou triporteur : catégorie 5. */
    moto: () => {
      recommencer();
      const auto = branches?.find((b) => b.type === 'AUTO');
      if (!auto) { router.push('/simulation/branche'); return; }
      modifier({ brancheId: auto.id, categorie: 5 });
      router.push('/simulation/carte-grise');
    },
  };
}

/** Tranches de puissance du mini-simulateur (maquette V4) : prix « à partir de » au bas de la tranche. */
const PUISSANCES = [
  { libelle: '2–4 CV', min: 2, cv: 3 },
  { libelle: '5–7 CV', min: 5, cv: 6 },
  { libelle: '8 CV +', min: 8, cv: 8 },
] as const;

/**
 * Prix mensuel affiché à l'accueil : le prix annuel divisé par 12, arrondi au franc supérieur.
 * Le contrat reste annuel (le contrat d'un mois coûte plus cher au mois) : la ligne du dessous le dit.
 */
function parMois(annuel: number): number {
  return Math.ceil(annuel / 12);
}

/** Prix « à partir de » par puissance (une lecture, mise en cache par le serveur) ; vide en cas d'échec. */
function usePrixMinimum(): Record<number, number> {
  const api = useApi();
  const [prix, setPrix] = useState<Record<number, number>>({});
  useEffect(() => {
    appeler(() => api.GET('/simulations/auto/prix-minimum', { params: { query: { categorie: 1, puissanceCv: PUISSANCES.map((p) => p.min) } } }))
      .then((r) => { if (r.ok) setPrix(Object.fromEntries(r.donnees.prix.map((p) => [p.puissanceFiscaleCv, p.montant]))); });
  }, [api]);
  return prix;
}

function AccueilInvite() {
  const api = useApi();
  const marges = useSafeAreaInsets();
  const demarrer = useDemarrer();
  const prix = usePrixMinimum();
  const [puissance, setPuissance] = useState(1);
  const aPartirDe = prix[PUISSANCES[puissance].min];
  const [compagnies, setCompagnies] = useState<Compagnie[]>([]);
  useEffect(() => {
    appeler(() => api.GET('/compagnies')).then((r) => { if (r.ok) setCompagnies(r.donnees); });
  }, [api]);

  return (
    <View style={[s.plein, { backgroundColor: FOND }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={[s.bandeau, { paddingTop: marges.top + 16, paddingBottom: 96, gap: 26 }]}>
          <View style={s.ligneEntre}>
            <Logo taille={20} sombre />
            <Pressable testID="compte" accessibilityRole="button" onPress={() => router.push({ pathname: '/compte/connexion', params: { suite: '/' } })}
              style={({ pressed }) => [s.connexion, pressed && { opacity: 0.8 }]}>
              <Icone nom="personne" taille={18} couleur={C.blanc} epaisseur={1.8} />
              <Texte style={{ color: C.blanc, fontFamily: F.gras, fontSize: 13 }}>Se connecter</Texte>
            </Pressable>
          </View>
          <View style={{ gap: 10 }}>
            <View style={s.accroche}>
              <Icone nom="eclair" taille={14} couleur="#FFB48F" epaisseur={2} />
              <Texte style={{ color: '#FFB48F', fontFamily: F.gras, fontSize: 12 }}>Attestation en 2 minutes</Texte>
            </View>
            <Texte accessibilityRole="header" style={s.titre}>Assurez votre véhicule au meilleur prix</Texte>
            <Texte style={{ color: '#C9CDEA', fontSize: 14, lineHeight: 20 }}>Comparez les assureurs, payez par mobile, recevez l'attestation sur votre téléphone.</Texte>
          </View>
        </View>

        <View style={[s.corps, { marginTop: -72 }]}>
          {/* Visiteur revenu après une coupure : la reprise passe avant tout le reste. */}
          <CarteReprise />
          <View style={[s.carteOmbre, { gap: 16 }]}>
            <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: V3.bleu }}>Que voulez-vous assurer ?</Texte>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable testID="simuler-voiture" accessibilityRole="button" accessibilityLabel="Automobile" onPress={() => demarrer.voiture(PUISSANCES[puissance].cv)}
                style={({ pressed }) => [s.type, { borderColor: C.orange, borderWidth: 2, backgroundColor: '#FFF3EC' }, pressed && { opacity: 0.85 }]}>
                <Icone nom="voiture" taille={32} couleur={C.orange} epaisseur={1.8} />
                <Texte style={{ fontFamily: F.gras, fontSize: 14, color: V3.bleu }}>Automobile</Texte>
              </Pressable>
              <Pressable testID="simuler-moto" accessibilityRole="button" accessibilityLabel="Moto" onPress={demarrer.moto}
                style={({ pressed }) => [s.type, { borderColor: LIGNE, borderWidth: 1.5 }, pressed && { opacity: 0.85 }]}>
                <Icone nom="moto" taille={32} couleur={V3.bleu} epaisseur={1.8} />
                <Texte style={{ fontFamily: F.gras, fontSize: 14, color: V3.bleu }}>Moto</Texte>
              </Pressable>
            </View>
            <View style={{ gap: 8 }}>
              <Texte style={{ fontSize: 13, fontFamily: F.gras, color: GRIS }}>Puissance (sur la carte grise)</Texte>
              <View accessibilityRole="radiogroup" accessibilityLabel="Puissance fiscale" style={{ flexDirection: 'row', gap: 8 }}>
                {PUISSANCES.map((p, i) => {
                  const choisi = i === puissance;
                  return (
                    <Pressable key={p.libelle} testID={`puissance-${p.min}`} accessibilityRole="radio" accessibilityState={{ checked: choisi }}
                      onPress={() => setPuissance(i)} style={[s.puissance, choisi ? s.puissanceChoisie : null]}>
                      <Texte style={{ fontSize: 13, fontFamily: choisi ? F.gras : F.demi, color: choisi ? C.blanc : C.encre }}>{p.libelle}</Texte>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {aPartirDe !== undefined && (
              <View testID="a-partir-de" accessibilityLiveRegion="polite" style={{ gap: 2, alignItems: 'center' }}>
                <Texte style={{ fontSize: 14, color: GRIS, textAlign: 'center' }}>
                  {'À partir de '}<Texte style={{ fontSize: 18, fontFamily: F.tresGras, color: V3.bleu }}>{`${formaterMontant(parMois(aPartirDe))}\u00a0F`}</Texte>{' par mois'}
                </Texte>
                <Texte style={{ fontSize: 12, color: GRIS, textAlign: 'center' }}>{`Contrat d'un an : ${formaterMontant(aPartirDe)}\u00a0F`}</Texte>
              </View>
            )}
            <Pressable testID="accueil-voir-prix" accessibilityRole="button" onPress={() => demarrer.voiture(PUISSANCES[puissance].cv)}
              style={({ pressed }) => [s.cta, pressed && { opacity: 0.88 }]}>
              <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 16 }}>Voir les prix</Texte>
              <Icone nom="fleche" taille={20} couleur={C.blanc} epaisseur={2.4} />
            </Pressable>
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
              <Icone nom="coche" taille={14} couleur="#00796F" epaisseur={2.4} />
              <Texte style={{ fontSize: 12, color: GRIS }}>Gratuit, sans créer de compte</Texte>
            </View>
            <Pressable accessibilityRole="link" onPress={demarrer.toutes} hitSlop={8} style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}>
              <Texte style={{ fontSize: 13, fontFamily: F.gras, color: V3.bleu, textDecorationLine: 'underline' }}>Autre assurance : santé, habitation, voyage</Texte>
            </Pressable>
          </View>

          <Section titre="Simple comme 1, 2, 3">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Etape icone="calculatrice" fond="#E6E9FF" couleur={V3.bleu} libelle="1. Je simule" />
              <Etape icone="paiementMobile" fond="#FFF3EC" couleur="#C2440A" libelle="2. Je paie par mobile" />
              <Etape icone="attestation" fond="#E0F4F1" couleur="#00796F" libelle="3. Je reçois l'attestation" />
            </View>
          </Section>

          <View style={[s.carte, { gap: 12 }]}>
            <Texte style={{ fontSize: 13, fontFamily: F.gras, color: C.gris }}>Payez avec</Texte>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['WAVE', 'Wave'], ['OM', 'Orange Money'], ['FREE', 'Free Money'], ['CARTE', 'Carte bancaire']].map(([code, nom]) => (
                <View key={code} accessible accessibilityRole="image" accessibilityLabel={`Logo ${nom}`} style={s.moyen}>
                  <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: V3.bleu }}>{code}</Texte>
                </View>
              ))}
            </View>
          </View>

          {compagnies.length > 0 && (
            <Section titre="Assureurs partenaires">
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {compagnies.map((c) => (
                  <View key={c.code} accessible accessibilityRole="image" accessibilityLabel={`Logo ${c.nom}`} style={s.partenaire}>
                    <Texte style={{ fontFamily: F.tresGras, fontSize: 10, color: V3.bleu }}>{c.code}</Texte>
                  </View>
                ))}
              </ScrollView>
            </Section>
          )}

          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/compte/inscription', params: { suite: '/' } })}
            style={({ pressed }) => [s.carteBleue, pressed && { opacity: 0.9 }]}>
            <View style={[s.carreIcone, { backgroundColor: 'rgba(255,255,255,0.12)' }]}><Icone nom="personne" taille={22} couleur={C.blanc} epaisseur={1.8} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 14 }}>Créez votre compte</Texte>
              <Texte style={{ color: '#C9CDEA', fontSize: 12, lineHeight: 16 }}>Retrouvez vos contrats et soyez prévenu avant l'échéance</Texte>
            </View>
            <Icone nom="chevron" taille={20} couleur={C.blanc} epaisseur={2.2} />
          </Pressable>
        </View>
      </ScrollView>
      <BarreBas onglets={[
        { libelle: 'Accueil', icone: 'accueil', actif: true },
        { simuler: true, surAppui: demarrer.toutes },
        { libelle: 'Aide', icone: 'casque', surAppui: () => router.push({ pathname: '/bientot', params: { titre: 'Aide' } }) },
      ]} />
    </View>
  );
}

function AccueilClient({ moi }: { moi: Moi }) {
  const api = useApi();
  const marges = useSafeAreaInsets();
  const demarrer = useDemarrer();
  const { recommencer, modifier } = useSimulation();
  const [contrat, setContrat] = useState<Contrat | null | undefined>(undefined);
  // Rechargé à chaque retour sur l'accueil : un contrat vient peut-être d'être payé.
  useFocusEffect(useCallback(() => {
    appeler(() => api.GET('/contrats', { params: { query: { taille: 100 } } })).then((r) => {
      if (!r.ok) { setContrat((avant) => avant ?? null); return; }
      // Le contrat actif qui se termine le premier : c'est lui qu'il faut renouveler.
      const actifs = r.donnees.contenu.filter((c) => c.statut === 'ACTIF').sort((a, b) => a.dateFin.localeCompare(b.dateFin));
      setContrat(actifs[0] ?? null);
    });
  }, [api]));

  const prenom = moi.prenom?.trim() || '';
  const nomComplet = `${prenom} ${(moi.nom ?? '').toUpperCase()}`.trim() || 'Mon compte';
  const initiales = ((prenom[0] ?? '') + (moi.nom?.[0] ?? '')).toUpperCase() || '?';
  const renouveler = (c: Contrat) => { recommencer(); modifier(reponsesDepuisVehicule(c.vehicule)); router.push('/simulation/vehicule'); };

  return (
    <View style={[s.plein, { backgroundColor: FOND }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={[s.bandeau, { paddingTop: marges.top + 16, paddingBottom: 110 }]}>
          <Pressable testID="compte" accessibilityRole="button" accessibilityLabel={`Mon compte, ${nomComplet}`} onPress={() => router.push('/compte')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'flex-start', maxWidth: '100%', minHeight: 48 }}>
            <View style={s.avatar}><Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 15 }}>{initiales}</Texte></View>
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Texte style={{ color: '#C9CDEA', fontSize: 12 }}>Bonjour,</Texte>
              <Texte accessibilityRole="header" style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 18 }}>{nomComplet}</Texte>
            </View>
          </Pressable>
        </View>

        <View style={[s.corps, { marginTop: -88 }]}>
          {contrat === undefined ? (
            <View style={[s.carteOmbre, { alignItems: 'center' }]}><ActivityIndicator color={V3.bleu} accessibilityLabel="Chargement du contrat" /></View>
          ) : contrat ? (
            <CarteContrat contrat={contrat} surRenouveler={() => renouveler(contrat)} />
          ) : (
            <View style={[s.carteOmbre, { gap: 14 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={[s.carreIcone, { backgroundColor: V3.lavande }]}><Icone nom="bouclier" taille={24} couleur={V3.bleu} epaisseur={1.8} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Texte style={{ fontFamily: F.tresGras, fontSize: 15 }}>Aucun contrat en cours</Texte>
                  <Texte style={{ fontSize: 12, color: GRIS }}>Assurez votre véhicule en quelques minutes</Texte>
                </View>
              </View>
              <Pressable testID="accueil-voir-prix" accessibilityRole="button" onPress={() => demarrer.voiture()} style={({ pressed }) => [s.cta, pressed && { opacity: 0.88 }]}>
                <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 16 }}>Voir les prix</Texte>
                <Icone nom="fleche" taille={20} couleur={C.blanc} epaisseur={2.4} />
              </Pressable>
            </View>
          )}

          <CarteReprise />

          <Pressable testID="nouvelle-simulation" accessibilityRole="button" accessibilityLabel="Nouvelle simulation. Comparez les prix" onPress={demarrer.toutes}
            style={({ pressed }) => [s.carteBleue, { padding: 18 }, pressed && { opacity: 0.9 }]}>
            <View style={[s.carreIcone, { width: 52, height: 52, borderRadius: 16, backgroundColor: C.orange }]}><Icone nom="plus" taille={26} couleur={C.blanc} epaisseur={2.2} /></View>
            <View style={{ flex: 1, gap: 3 }}>
              <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 16 }}>Nouvelle simulation</Texte>
              <Texte style={{ color: '#C9CDEA', fontSize: 12 }}>Un autre véhicule ? Comparez les prix</Texte>
            </View>
            <Icone nom="chevron" taille={20} couleur={C.blanc} epaisseur={2.2} />
          </Pressable>

          <Section titre="Mon espace">
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Raccourci libelle="Mes simulations" court="Simulations" icone="calculatrice" fond="#E3F2FA" couleur="#0A6A94" cible="/simulations" />
              <Raccourci libelle="Mes contrats" court="Contrats" icone="bouclier" fond={V3.lavande} couleur={V3.bleu} cible="/contrats" />
              <Raccourci libelle="Mes objets" court="Véhicules" icone="voiture" fond="#F1E8FB" couleur="#6A2FB0" cible="/objets" />
              <Raccourci libelle="Sinistres" court="Sinistres" icone="attention" fond="#FDEAEA" couleur="#B02E2E" cible="/sinistres" />
            </View>
          </Section>
        </View>
      </ScrollView>
      <BarreBas onglets={[
        { libelle: 'Accueil', icone: 'accueil', actif: true },
        { libelle: 'Contrats', icone: 'bouclierVide', surAppui: () => router.push('/contrats') },
        { simuler: true, surAppui: demarrer.toutes },
        { libelle: 'Sinistres', icone: 'attention', surAppui: () => router.push('/sinistres') },
        { libelle: 'Profil', icone: 'personne', surAppui: () => router.push('/compte') },
      ]} />
    </View>
  );
}

function CarteContrat({ contrat: c, surRenouveler }: { contrat: Contrat; surRenouveler: () => void }) {
  const jour = aujourdhui();
  const urgent = bientotFini(c, jour);
  return (
    <View testID="contrat-en-cours" style={[s.carteOmbre, { gap: 14 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Contrat ${c.vehicule.immatriculation}, ${nomCourt(c.compagnie.nom)}`} onPress={() => router.push(`/contrats/${c.id}`)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[s.carreIcone, { width: 48, height: 48, borderRadius: 14, backgroundColor: V3.lavande }]}><Icone nom={c.vehicule.categorie === 5 ? 'moto' : 'voiture'} taille={26} couleur={V3.bleu} epaisseur={1.8} /></View>
        <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
          <Plaque numero={c.vehicule.immatriculation} />
          <Texte style={{ fontSize: 12, color: GRIS }}>{nomCourt(c.compagnie.nom)}</Texte>
        </View>
        <Icone nom="chevron" taille={20} couleur={GRIS} epaisseur={2} />
      </Pressable>
      <View style={{ alignSelf: 'flex-start' }}><Badge libelle={echeance(c, jour)} fond={urgent ? V3.jaune : V3.vertFond} couleur={urgent ? V3.jauneTexte : C.vert} /></View>
      <Periode debut={dateCourte(c.dateDebut)} fin={dateCourte(c.dateFin)} part={partEcoulee(c, jour)} couleur={urgent ? '#F3B414' : V3.bleu} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {c.attestationDisponible && (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/contrats/${c.id}/attestation`)} style={({ pressed }) => [s.boutonContour, pressed && { backgroundColor: C.doux }]}>
            <Icone nom="telecharger" taille={18} couleur={V3.bleu} epaisseur={1.9} />
            <Texte style={{ fontFamily: F.gras, fontSize: 14, color: V3.bleu }}>Attestation</Texte>
          </Pressable>
        )}
        {urgent ? (
          <Pressable accessibilityRole="button" onPress={surRenouveler} style={({ pressed }) => [s.boutonPlein, pressed && { opacity: 0.88 }]}>
            <Icone nom="recharger" taille={18} couleur={C.blanc} epaisseur={2.2} />
            <Texte style={{ fontFamily: F.tresGras, fontSize: 14, color: C.blanc }}>Renouveler</Texte>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/contrats/${c.id}`)} style={({ pressed }) => [s.boutonContour, pressed && { backgroundColor: C.doux }]}>
            <Texte style={{ fontFamily: F.gras, fontSize: 14, color: V3.bleu }}>Voir le contrat</Texte>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Simulation interrompue (application fermée, réseau coupé) : on la reprend là où on l'avait laissée. */
function CarteReprise() {
  const { brouillon, modifier, oublierBrouillon } = useSimulation();
  if (!brouillon) return null;
  const reprendre = () => {
    modifier(brouillon.reponses);
    for (const chemin of cheminsReprise(brouillon.etape)) router.push(chemin);
  };
  const resume = resumeBrouillon(brouillon.reponses);
  return (
    <View testID="reprendre-simulation" style={[s.carte, s.reprise]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Reprendre ma simulation. ${resume}`} onPress={reprendre}
        style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }, pressed && { opacity: 0.8 }]}>
        <View style={[s.carreIcone, { backgroundColor: '#FFF3EC' }]}><Icone nom="recharger" taille={22} couleur={C.orange} epaisseur={2} /></View>
        <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <Texte style={{ fontFamily: F.tresGras, fontSize: 15, color: V3.bleu }}>Reprendre ma simulation</Texte>
          <Texte style={{ fontSize: 12, color: GRIS }}>{resume}</Texte>
        </View>
        <Icone nom="chevron" taille={20} couleur={V3.bleu} epaisseur={2.2} />
      </Pressable>
      <Pressable testID="oublier-simulation" accessibilityRole="button" accessibilityLabel="Effacer cette simulation" onPress={oublierBrouillon}
        hitSlop={8} style={({ pressed }) => [s.oublier, pressed && { backgroundColor: C.doux }]}>
        <Icone nom="fermer" taille={16} couleur={GRIS} epaisseur={2} />
      </Pressable>
    </View>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Texte style={{ fontFamily: F.tresGras, fontSize: 16, color: V3.bleu }}>{titre}</Texte>
      {children}
    </View>
  );
}

function Etape({ icone, fond, couleur, libelle }: { icone: NomIcone; fond: string; couleur: string; libelle: string }) {
  return (
    <View style={[s.carte, { flex: 1, paddingHorizontal: 10, paddingVertical: 14, alignItems: 'center', gap: 10 }]}>
      <View style={[s.carreIcone, { width: 48, height: 48, borderRadius: 14, backgroundColor: fond }]}><Icone nom={icone} taille={24} couleur={couleur} epaisseur={1.8} /></View>
      <Texte style={{ fontSize: 12, fontFamily: F.gras, textAlign: 'center', lineHeight: 16 }}>{libelle}</Texte>
    </View>
  );
}

function Raccourci({ libelle, court, icone, fond, couleur, cible }: { libelle: string; court: string; icone: NomIcone; fond: string; couleur: string; cible: '/simulations' | '/contrats' | '/objets' | '/sinistres' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={libelle} onPress={() => router.push(cible)}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', gap: 8 }, pressed && { opacity: 0.8 }]}>
      <View style={[s.carreIcone, { width: 60, height: 60, borderRadius: 18, backgroundColor: fond }]}><Icone nom={icone} taille={26} couleur={couleur} epaisseur={1.8} /></View>
      <Texte style={{ fontSize: 11, fontFamily: F.gras, textAlign: 'center' }}>{court}</Texte>
    </Pressable>
  );
}

type Onglet = { simuler: true; surAppui: () => void } | { simuler?: false; libelle: string; icone: NomIcone; actif?: boolean; surAppui?: () => void };

/** Barre du bas, avec le bouton « Simuler » orange au centre. */
function BarreBas({ onglets }: { onglets: Onglet[] }) {
  const marges = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={[s.barre, { paddingBottom: marges.bottom, height: 76 + marges.bottom, paddingHorizontal: onglets.length > 3 ? 6 : 24 }]}>
      {onglets.map((o, i) => o.simuler ? (
        <Pressable key={i} testID="simuler" accessibilityRole="button" accessibilityLabel="Faire une simulation" onPress={o.surAppui}
          style={({ pressed }) => [s.boutonSimuler, pressed && { opacity: 0.9 }]}>
          <Icone nom="plus" taille={28} couleur={C.blanc} epaisseur={2.4} />
        </Pressable>
      ) : (
        <Pressable key={i} accessibilityRole="tab" accessibilityState={{ selected: !!o.actif }} onPress={o.surAppui} style={s.onglet}>
          <Icone nom={o.icone} taille={24} couleur={o.actif ? V3.bleu : GRIS} epaisseur={o.actif ? 2 : 1.8} />
          <Texte style={{ fontSize: 11, fontFamily: o.actif ? F.gras : F.demi, color: o.actif ? V3.bleu : GRIS }}>{o.libelle}</Texte>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  plein: { flex: 1 },
  reprise: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: '#FFD2BC' },
  oublier: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bandeau: { backgroundColor: V3.bleu, paddingHorizontal: 20, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  ligneEntre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  connexion: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)' },
  accroche: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(243,90,18,0.18)' },
  titre: { color: C.blanc, fontFamily: F.tresGras, fontSize: 30, lineHeight: 35 },
  corps: { paddingHorizontal: 16, gap: 22 },
  carte: { backgroundColor: C.blanc, borderRadius: 18, padding: 16 },
  carteOmbre: { backgroundColor: C.blanc, borderRadius: 24, padding: 20, shadowColor: V3.bleu, shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  carteBleue: { backgroundColor: V3.bleu, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  type: { flex: 1, minHeight: 84, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10 },
  cta: { minHeight: 56, borderRadius: 16, backgroundColor: C.orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  carreIcone: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  moyen: { flex: 1, height: 44, borderRadius: 12, backgroundColor: '#F4F6FF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#C9CDEA', alignItems: 'center', justifyContent: 'center' },
  partenaire: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.blanc, borderWidth: 1, borderColor: LIGNE, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  boutonContour: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: LIGNE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  boutonPlein: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: C.orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  barre: { backgroundColor: C.blanc, borderTopWidth: 1, borderTopColor: '#E6E8F0', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  onglet: { minWidth: 60, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 4 },
  boutonSimuler: { width: 64, height: 64, marginTop: -32, borderRadius: 32, backgroundColor: C.orange, borderWidth: 4, borderColor: FOND, alignItems: 'center', justifyContent: 'center', shadowColor: C.orange, shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  puissance: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: LIGNE, backgroundColor: C.blanc, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  puissanceChoisie: { borderWidth: 0, backgroundColor: V3.bleu },
});
