import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { appeler, type Contrat, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { accueil, retour } from '../../session/navigation';
import { useSimulation } from '../../simulation/ContexteSimulation';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import { formaterMontant } from '../../simulation/regles';
import { bientotFini, echeance, nomFormule, partEcoulee, reponsesDepuisVehicule } from '../../souscription/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Pastille } from '../../ui/Garantie';
import { Icone } from '../../ui/Icone';
import { BoutonPrincipal, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, F } from '../../ui/theme';
import { Badge, BoutonCarte, CarreVoiture, EcranCarte, estVehiculeMoto, LogoCompagnie, nomCourt, Periode, Plaque, V3 } from '../../ui/v3';

/** Mes contrats (maquette V3 « mes contrats ») : en cours et terminés, période, échéance, attestation. */
export default function MesContrats() {
  const api = useApi();
  const { recommencer, modifier } = useSimulation();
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
  const alerte = enCours.find((c) => bientotFini(c, jour));
  const renouveler = (c: Contrat) => { recommencer(); modifier(reponsesDepuisVehicule(c.vehicule)); router.push('/simulation/vehicule'); };

  return (
    <EcranCarte titre="Mes contrats" surRetour={retour} surFermer={accueil}>
      <View accessibilityRole="tablist" style={s.onglets}>
        {([['cours', `En cours · ${enCours.length}`], ['termines', `Terminés · ${termines.length}`]] as const).map(([cle, libelle]) => (
          <Pressable key={cle} accessibilityRole="tab" accessibilityState={{ selected: onglet === cle }} onPress={() => setOnglet(cle)}
            style={[s.onglet, onglet === cle && { backgroundColor: V3.bleu }]}>
            <Texte style={{ fontSize: 14, fontFamily: onglet === cle ? F.tresGras : F.gras, color: onglet === cle ? C.blanc : C.gris }}>{libelle}</Texte>
          </Pressable>
        ))}
      </View>
      {onglet === 'cours' && alerte && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/contrats/${alerte.id}`)} style={s.alerte}>
          <View style={s.alerteIcone}><Icone nom="attention" taille={22} couleur={C.blanc} epaisseur={2} /></View>
          <Texte style={{ flex: 1, fontSize: 13, lineHeight: 18, fontFamily: F.gras, color: V3.jauneTexte }}>
            {`L'assurance de la ${alerte.vehicule.immatriculation} ${echeance(alerte, jour).replace(/^F/, 'f')}.`}
          </Texte>
          <Icone nom="fleche" taille={18} couleur={V3.jauneTexte} epaisseur={2.4} />
        </Pressable>
      )}
      {liste.length === 0 && (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
          <Icone nom="contrats" taille={48} couleur={C.inactif} epaisseur={1.6} />
          <Texte style={{ color: C.gris, textAlign: 'center' }}>{onglet === 'cours' ? "Vous n'avez pas encore de contrat en cours." : 'Aucun contrat terminé.'}</Texte>
          {onglet === 'cours' && <View style={{ alignSelf: 'stretch' }}><BoutonPrincipal libelle="Faire une simulation" icone="auto" surAppui={() => { recommencer(); router.push('/simulation/branche'); }} /></View>}
        </View>
      )}
      {liste.map((c) => {
        const fin = bientotFini(c, jour);
        const garanties = c.lignes.filter((l) => l.statut === 'ACCORDEE');
        return (
          <View key={c.id} testID={`contrat-${c.numero}`} style={s.carte}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${c.vehicule.immatriculation}, ${c.compagnie.nom}, ${echeance(c, jour)}`}
              onPress={() => router.push(`/contrats/${c.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CarreVoiture moto={estVehiculeMoto(c.vehicule)} />
              <View style={{ flex: 1, gap: 4 }}>
                <Plaque numero={c.vehicule.immatriculation} etiree />
                <Texte style={{ fontSize: 12, fontFamily: F.demi, color: C.gris }}>
                  {`${nomCourt(c.compagnie.nom)} ${nomFormule(garanties.map((l) => l.garantie.code))} · ${formaterMontant(c.totalPaye)} F`}
                </Texte>
              </View>
              <LogoCompagnie code={c.compagnie.code} />
            </Pressable>
            <Periode debut={dateCourte(c.dateDebut)} fin={dateCourte(c.dateFin)} part={partEcoulee(c, jour)} couleur={fin ? V3.brun : V3.bleu} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Badge libelle={echeance(c, jour)} fond={c.statut === 'ANNULE' ? C.rougeFond : fin ? V3.jaune : V3.lavande}
                couleur={c.statut === 'ANNULE' ? C.rouge : fin ? V3.brun : V3.bleu} />
              <View style={{ flexDirection: 'row', gap: 4 }}>{garanties.map((l) => <Pastille key={l.garantie.code} code={l.garantie.code} taille={26} />)}</View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {c.attestationDisponible && (
                <BoutonCarte testID={`attestation-${c.numero}`} libelle="Attestation" icone="qr" fond={V3.lavande} couleur={V3.bleu}
                  surAppui={() => router.push(`/contrats/${c.id}/attestation`)} />
              )}
              {fin && <BoutonCarte libelle="Renouveler" icone="recharger" fond={C.orange} couleur={C.blanc} flex={1.3} surAppui={() => renouveler(c)} />}
            </View>
          </View>
        );
      })}
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  onglets: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: 999, backgroundColor: V3.doux },
  onglet: { flex: 1, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  alerte: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: V3.jaune },
  alerteIcone: { width: 40, height: 40, borderRadius: 12, backgroundColor: V3.brun, alignItems: 'center', justifyContent: 'center' },
  carte: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, gap: 10 },
});
