import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { appeler, type Devis, type Panne } from '../api/client';
import { useApi } from '../api/ContexteApi';
import { accueil, retour } from '../session/navigation';
import { useSimulation } from '../simulation/ContexteSimulation';
import { ajouterJours, aujourdhui, dateCourte } from '../simulation/offres';
import { formaterMontant } from '../simulation/regles';
import { demandeDepuisDevis, nomBranche, nomFormule } from '../souscription/outils';
import { EcranPanne } from '../ui/EcranPanne';
import { Icone } from '../ui/Icone';
import { MessageErreur, Texte } from '../ui/composants';
import { Chargement } from '../ui/souscription';
import { C, ECHELLE_MAX, F } from '../ui/theme';
import { Badge, BoutonCarte, BoutonPilule, CarreVoiture, EcranCarte, estVehiculeMoto, LogoCompagnie, nomCourt, V3, useEtroit } from '../ui/v3';

/** Mes simulations (maquette V3 « mes simulations », P18) : devis récents (durée réglée dans le back office, 15 jours par défaut) ; prix garanti jusqu'à `valideJusquA`. */
export default function MesSimulations() {
  const etroit = useEtroit();
  const api = useApi();
  const { recommencer } = useSimulation();
  const [devis, setDevis] = useState<Devis[] | null>(null);
  const [panne, setPanne] = useState<Panne | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [occupe, setOccupe] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [branche, setBranche] = useState<'tous' | 'auto' | 'moto'>('tous');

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
    setOccupe(d.id);
    const r = await appeler(() => api.POST('/souscriptions/devis', { body: demandeDepuisDevis(d, ajouterJours(aujourdhui(), 1)) }));
    setOccupe(null);
    if (r.ok) router.push(`/souscription/devis/${r.donnees.id}`); else setPanne(r.panne);
  };
  const supprimer = async (d: Devis) => {
    setOccupe(d.id);
    const r = await appeler(() => api.DELETE('/souscriptions/devis/{id}', { params: { path: { id: d.id } } }));
    setOccupe(null);
    if (r.ok) setDevis((liste) => (liste ?? []).filter((x) => x.id !== d.id)); else setPanne(r.panne);
  };

  const filtre = recherche.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const motos = devis.filter((d) => estVehiculeMoto(d.vehicule)).length;
  const puces = [
    { cle: 'tous' as const, libelle: 'Tous', nombre: devis.length, icone: null },
    { cle: 'auto' as const, libelle: 'Auto', nombre: devis.length - motos, icone: 'auto' as const },
    { cle: 'moto' as const, libelle: 'Moto', nombre: motos, icone: 'moto' as const },
  ].filter((p) => p.cle === 'tous' || p.nombre > 0);
  const visibles = devis.filter((d) => (branche === 'tous' || (branche === 'moto') === estVehiculeMoto(d.vehicule)) && (!filtre
    || d.vehicule.immatriculation.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(filtre)
    || d.compagnie.nom.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(filtre)));

  const pied = <BoutonPilule testID="nouvelle-simulation" libelle="NOUVELLE SIMULATION" icone="auto" surAppui={() => { recommencer(); router.push('/simulation/branche'); }} />;

  return (
    <EcranCarte titre="Mes simulations" surRetour={retour} surFermer={accueil} pied={pied}>
      <View style={s.recherche}>
        <Icone nom="loupe" taille={20} couleur={C.gris} epaisseur={2} />
        <TextInput maxFontSizeMultiplier={ECHELLE_MAX} testID="recherche" accessibilityLabel="Rechercher" value={recherche} onChangeText={setRecherche} placeholder="Immatriculation ou assureur"
          placeholderTextColor="#6B6E75" autoCapitalize="characters" style={s.saisie} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {puces.map((p) => {
          const actif = branche === p.cle;
          return (
            <Pressable key={p.cle} testID={`filtre-${p.cle}`} accessibilityRole="button" accessibilityState={{ selected: actif }}
              onPress={() => setBranche(p.cle)} style={[s.puce, actif && { backgroundColor: V3.bleu }]}>
              {p.icone && <Icone nom={p.icone} taille={18} couleur={actif ? C.blanc : V3.bleu} epaisseur={2} />}
              <Texte style={{ fontSize: 13, fontFamily: F.gras, color: actif ? C.blanc : undefined }}>{`${p.libelle} · ${p.nombre}`}</Texte>
            </Pressable>
          );
        })}
      </View>
      {panne?.type === 'saisie' && <MessageErreur>{panne.probleme.detail ?? "L'action n'a pas abouti."}</MessageErreur>}
      {devis.length === 0 && (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
          <Icone nom="simulations" taille={48} couleur={C.inactif} epaisseur={1.6} />
          <Texte style={{ color: C.gris, textAlign: 'center', maxWidth: 280 }}>Choisissez une offre après une simulation : votre devis sera gardé ici quelques jours.</Texte>
        </View>
      )}
      {visibles.map((d) => {
        const valide = d.statut === 'VALIDE' && Date.parse(d.valideJusquA) > maintenant;
        const minutes = Math.max(1, Math.ceil((Date.parse(d.valideJusquA) - maintenant) / 60_000));
        const titre = `${nomBranche(d.vehicule)} · ${nomCourt(d.compagnie.nom)} ${nomFormule(d.lignes.map((l) => l.garantie.code))}`;
        return (
          <View key={d.id} testID={`devis-${d.id}`} style={s.carte}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${titre}, ${formaterMontant(d.totalAPayer)} francs`}
              onPress={() => router.push(`/souscription/devis/${d.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {!etroit && <CarreVoiture moto={estVehiculeMoto(d.vehicule)} />}
              <LogoCompagnie code={d.compagnie.code} largeur={etroit ? 48 : 56} hauteur={etroit ? 40 : 44} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{titre}</Texte>
                <Texte style={{ fontSize: 11, color: C.gris }}>{`${d.vehicule.immatriculation} · ${dateCourte(d.creeLe.slice(0, 10))}`}</Texte>
                {etroit && <Texte style={{ marginTop: 2, fontSize: 17, fontFamily: F.tresGras, color: V3.bleu }}>{`${formaterMontant(d.totalAPayer)} F`}</Texte>}
              </View>
              {!etroit && <Texte style={{ fontSize: 18, fontFamily: F.tresGras, color: V3.bleu }}>{`${formaterMontant(d.totalAPayer)} F`}</Texte>}
            </Pressable>
            {d.statut === 'PAYE' ? (
              <Badge testID={`etat-${d.id}`} libelle="Payé · contrat actif" icone="bouclier" fond={V3.vertFond} couleur={C.vert} />
            ) : valide ? (
              <Badge testID={`etat-${d.id}`} libelle={`Prix garanti encore ${minutes} min`} fond={V3.vertFond} couleur={C.vert} />
            ) : (
              <Badge testID={`etat-${d.id}`} libelle="Prix à mettre à jour" icone="recharger" fond={V3.jaune} couleur={V3.jauneTexte} />
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {d.statut === 'PAYE' && d.contratId ? (
                <BoutonCarte libelle="Attestation" icone="qr" fond={V3.lavande} couleur={V3.bleu} hauteur={48}
                  surAppui={() => router.push(`/contrats/${d.contratId}/attestation`)} />
              ) : valide ? (
                <BoutonCarte testID={`payer-${d.id}`} libelle="Payer" icone="billet" fond={C.orange} couleur={C.blanc} hauteur={48}
                  surAppui={() => router.push(`/souscription/devis/${d.id}`)} />
              ) : (
                <BoutonCarte testID={`nouveau-prix-${d.id}`} libelle={occupe === d.id ? 'Un instant…' : 'Nouveau prix'} icone="recharger" fond={V3.bleu} couleur={C.blanc}
                  hauteur={48} desactive={!!occupe} surAppui={() => nouveauPrix(d)} />
              )}
              {d.statut !== 'PAYE' && (
                <Pressable testID={`supprimer-${d.id}`} accessibilityRole="button" accessibilityLabel="Supprimer ce devis" disabled={!!occupe}
                  onPress={() => supprimer(d)} style={s.supprimer}>
                  <Icone nom="poubelle" taille={22} couleur={C.rouge} epaisseur={2} />
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  recherche: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 16, borderRadius: 999, backgroundColor: V3.doux },
  saisie: { flex: 1, minWidth: 0, fontSize: 15, fontFamily: F.demi, color: C.encre, paddingVertical: 10 },
  puce: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: V3.doux },
  carte: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.ligne, backgroundColor: C.blanc, gap: 12 },
  supprimer: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.rougeFond, alignItems: 'center', justifyContent: 'center' },
});
