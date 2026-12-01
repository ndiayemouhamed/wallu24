import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Devis, type Panne } from '../api/client';
import { useApi } from '../api/ContexteApi';
import { retour } from '../session/navigation';
import { useSimulation } from '../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui, dateCourte } from '../simulation/offres';
import { formaterMontant } from '../simulation/regles';
import { demandeDepuisDevis, nomFormule } from '../souscription/outils';
import { EcranPanne } from '../ui/EcranPanne';
import { Icone } from '../ui/Icone';
import { BoutonPrincipal, EnteteSimple, MessageErreur, Pied, Texte } from '../ui/composants';
import { Chargement } from '../ui/souscription';
import { C, F } from '../ui/theme';

/** Mes simulations (maquette V3, P18) : devis des 15 derniers jours ; prix recalculé après 30 minutes. */
export default function MesSimulations() {
  const api = useApi();
  const { recommencer } = useSimulation();
  const [devis, setDevis] = useState<Devis[] | null>(null);
  const [panne, setPanne] = useState<Panne | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [recalcul, setRecalcul] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/souscriptions/devis'));
    if (r.ok) setDevis(r.donnees); else setPanne(r.panne);
  }, [api]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (panne && panne.type !== 'saisie') return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!devis) return <Chargement libelle="Chargement de vos simulations" />;

  const nouveauPrix = async (d: Devis) => {
    setRecalcul(d.id);
    const r = await appeler(() => api.POST('/souscriptions/devis', { body: demandeDepuisDevis(d, ajouterJours(aujourdhui(), 1)) }));
    setRecalcul(null);
    if (r.ok) router.push(`/souscription/devis/${r.donnees.id}`); else setPanne(r.panne);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Mes simulations" surRetour={retour} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <Texte accessibilityRole="header" style={{ fontSize: 24, fontFamily: F.tresGras, color: C.bleu }}>Mes simulations</Texte>
        <Texte style={{ fontSize: 13, color: C.gris }}>{`${devis.length} devis gardé${devis.length > 1 ? 's' : ''} 15 jours. Le prix est garanti 30 minutes, puis recalculé.`}</Texte>
        {panne?.type === 'saisie' && <MessageErreur>{panne.probleme.detail ?? 'Le prix n\'a pas pu être recalculé.'}</MessageErreur>}
        {devis.length === 0 && (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
            <Icone nom="simulations" taille={48} couleur={C.inactif} epaisseur={1.6} />
            <Texte style={{ color: C.gris, textAlign: 'center', maxWidth: 280 }}>Choisissez une offre après une simulation : votre devis sera gardé ici 15 jours.</Texte>
          </View>
        )}
        {devis.map((d) => {
          const valide = d.statut === 'VALIDE' && Date.parse(d.valideJusquA) > maintenant;
          const minutes = Math.max(1, Math.ceil((Date.parse(d.valideJusquA) - maintenant) / 60_000));
          const titre = `Auto · ${d.compagnie.nom} ${nomFormule(d.lignes.map((l) => l.garantie.code))}`;
          return (
            <View key={d.id} testID={`devis-${d.id}`} style={s.carte}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${titre}, ${formaterMontant(d.totalAPayer)} francs`}
                onPress={() => router.push(`/souscription/devis/${d.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={s.logo}><Texte style={{ fontSize: 10, fontFamily: F.tresGras, color: C.bleu }}>{d.compagnie.code}</Texte></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>{titre}</Texte>
                  <Texte style={{ fontSize: 12, color: C.gris }}>{`${d.vehicule.immatriculation} · ${dateCourte(d.creeLe.slice(0, 10))}`}</Texte>
                </View>
                <Texte style={{ fontSize: 17, fontFamily: F.tresGras, color: C.bleu }}>{`${formaterMontant(d.totalAPayer)} F`}</Texte>
              </Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Texte testID={`etat-${d.id}`} style={{ flex: 1, fontSize: 13, fontFamily: F.gras, color: d.statut === 'PAYE' ? C.vert : valide ? C.bleu : '#6B4E00' }}>
                  {d.statut === 'PAYE' ? 'Payé · contrat actif' : valide ? `Prix garanti encore ${minutes} min` : 'Prix à mettre à jour'}
                </Texte>
                {d.statut === 'PAYE' && d.contratId ? (
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/contrats/${d.contratId}`)} style={[s.action, { backgroundColor: C.lavande }]}>
                    <Texte style={[s.actionTexte, { color: C.bleu }]}>Attestation</Texte>
                  </Pressable>
                ) : valide ? (
                  <Pressable testID={`payer-${d.id}`} accessibilityRole="button" onPress={() => router.push(`/souscription/devis/${d.id}`)} style={s.action}>
                    <Texte style={s.actionTexte}>Payer</Texte>
                  </Pressable>
                ) : (
                  <Pressable testID={`nouveau-prix-${d.id}`} accessibilityRole="button" disabled={!!recalcul} onPress={() => nouveauPrix(d)} style={[s.action, { backgroundColor: C.bleu }]}>
                    <Texte style={s.actionTexte}>{recalcul === d.id ? 'Un instant…' : 'Nouveau prix'}</Texte>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <Pied>
        <BoutonPrincipal testID="nouvelle-simulation" libelle="Nouvelle simulation" icone="auto" surAppui={() => { recommencer(); router.push('/simulation/branche'); }} />
      </Pied>
    </View>
  );
}

const s = StyleSheet.create({
  carte: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, gap: 12 },
  logo: { width: 52, height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.ligne, backgroundColor: '#F4F6FF', alignItems: 'center', justifyContent: 'center' },
  action: { height: 38, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.orange, justifyContent: 'center' },
  actionTexte: { fontSize: 14, fontFamily: F.tresGras, color: C.blanc },
});
