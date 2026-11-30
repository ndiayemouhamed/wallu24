import { accueil, retour } from '../../session/navigation';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Contrat, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import { formaterMontant } from '../../simulation/regles';
import { echeance, joursEntre } from '../../souscription/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { BoutonPrincipal, EnteteSimple, Texte } from '../../ui/composants';
import { Chargement, Encart } from '../../ui/souscription';
import { C, F } from '../../ui/theme';

/** Mes contrats (maquette V3) : en cours et terminés, échéance, accès à l'attestation. */
export default function MesContrats() {
  const api = useApi();
  const [contrats, setContrats] = useState<Contrat[] | null>(null);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [onglet, setOnglet] = useState<'cours' | 'termines'>('cours');

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/contrats', { params: { query: { taille: 100 } } }));
    if (r.ok) setContrats(r.donnees.contenu); else if (r.panne.type !== 'saisie') setPanne(r.panne); else setContrats([]);
  }, [api]);
  useEffect(() => { charger(); }, [charger]);

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!contrats) return <Chargement libelle="Chargement des contrats" />;

  const jour = aujourdhui();
  // Un contrat « en attente de paiement » n'est qu'un essai de paiement : il n'est pas montré.
  const enCours = contrats.filter((c) => c.statut === 'ACTIF');
  const termines = contrats.filter((c) => c.statut === 'EXPIRE' || c.statut === 'ANNULE');
  const liste = onglet === 'cours' ? enCours : termines;
  const bientotFini = enCours.find((c) => { const j = joursEntre(jour, c.dateFin); return j >= 0 && j <= 30 && c.dateDebut <= jour; });

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Mes contrats" surRetour={retour} surAccueil={accueil} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Mes contrats</Texte>
        <View accessibilityRole="tablist" style={s.onglets}>
          {([['cours', `En cours · ${enCours.length}`], ['termines', `Terminés · ${termines.length}`]] as const).map(([cle, libelle]) => (
            <Pressable key={cle} accessibilityRole="tab" accessibilityState={{ selected: onglet === cle }} onPress={() => setOnglet(cle)}
              style={[s.onglet, onglet === cle && s.ongletActif]}>
              <Texte style={{ fontSize: 14, fontFamily: F.gras, color: onglet === cle ? C.blanc : C.encre }}>{libelle}</Texte>
            </Pressable>
          ))}
        </View>
        {onglet === 'cours' && bientotFini && (
          <Encart icone="horloge" couleur="#6B4E00" fond="#FFF4D6">
            <Texte style={{ fontSize: 13, fontFamily: F.gras, color: '#6B4E00' }}>{`L'assurance de la ${bientotFini.vehicule.immatriculation} finit ${echeance(bientotFini, jour).replace('Finit ', '').toLowerCase()}.`}</Texte>
          </Encart>
        )}
        {liste.length === 0 && (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
            <Icone nom="contrats" taille={48} couleur={C.inactif} epaisseur={1.6} />
            <Texte style={{ color: C.gris, textAlign: 'center' }}>{onglet === 'cours' ? "Vous n'avez pas encore de contrat en cours." : 'Aucun contrat terminé.'}</Texte>
            {onglet === 'cours' && <View style={{ alignSelf: 'stretch' }}><BoutonPrincipal libelle="Faire une simulation" icone="auto" surAppui={() => router.replace('/simulation/branche')} /></View>}
          </View>
        )}
        {liste.map((c) => (
          <Pressable key={c.id} testID={`contrat-${c.numero}`} accessibilityRole="button"
            accessibilityLabel={`${c.vehicule.immatriculation}, ${c.compagnie.nom}, ${echeance(c, jour)}`}
            onPress={() => router.push(`/contrats/${c.id}`)} style={s.carte}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Texte style={{ fontSize: 18, fontFamily: F.tresGras }}>{c.vehicule.immatriculation}</Texte>
                <Texte style={{ fontSize: 13, color: C.gris }}>{`${c.compagnie.nom} · ${formaterMontant(c.totalPaye)} F`}</Texte>
              </View>
              <View style={s.logo}><Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: C.bleu }}>{c.compagnie.code}</Texte></View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Texte style={{ fontSize: 13, fontFamily: F.demi }}>{`${dateCourte(c.dateDebut)} → ${dateCourte(c.dateFin)}`}</Texte>
              <View style={s.badge}><Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: C.bleu }}>{echeance(c, jour)}</Texte></View>
            </View>
            {c.attestationDisponible && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icone nom="bouclier" taille={18} couleur={C.orange} epaisseur={2.2} />
                <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: C.orange }}>Attestation</Texte>
              </View>
            )}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  onglets: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: C.doux },
  onglet: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ongletActif: { backgroundColor: C.bleu },
  carte: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: C.ligne, gap: 12 },
  logo: { width: 56, height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.ligne, backgroundColor: '#F4F6FF', alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: C.lavande, justifyContent: 'center' },
});
