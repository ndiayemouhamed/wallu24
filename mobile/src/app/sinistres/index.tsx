import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { appeler, type Compagnie, type Contrat, type Panne } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import { accueil, retour } from '../../session/navigation';
import { aujourdhui, dateCourte } from '../../simulation/offres';
import { contratsDeclarables, dernierMessage, libelleType, STATUTS, TYPES, type Sinistre } from '../../sinistres/outils';
import { EcranPanne } from '../../ui/EcranPanne';
import { Icone } from '../../ui/Icone';
import { Morceaux, Texte } from '../../ui/composants';
import { Chargement } from '../../ui/souscription';
import { C, F } from '../../ui/theme';
import { CarreVoiture, EcranCarte, estVehiculeMoto, LogoCompagnie, nomCourt, Plaque, V3 } from '../../ui/v3';

const TEAL = '#00796F';
/**
 * Sinistres (maquette V3 « Accueil › Sinistres », revue le 08/12/2026) : déclarer en ligne d'abord, mes déclarations,
 * puis l'appel à l'assureur en secours (un par compagnie). Voiture et moto se distinguent par leur pictogramme.
 */
export default function Sinistres() {
  const api = useApi();
  const jour = aujourdhui();
  const [contrats, setContrats] = useState<Contrat[] | null>(null);
  const [sinistres, setSinistres] = useState<Sinistre[]>([]);
  const [compagnies, setCompagnies] = useState<Compagnie[]>([]);
  const [panne, setPanne] = useState<Exclude<Panne, { type: 'saisie' }> | null>(null);
  const [choisir, setChoisir] = useState(false);

  const charger = useCallback(async () => {
    setPanne(null);
    const [c, s] = await Promise.all([
      appeler(() => api.GET('/contrats', { params: { query: { taille: 100 } } })),
      appeler(() => api.GET('/sinistres', { params: { query: { taille: 100 } } })),
    ]);
    if (!c.ok) { if (c.panne.type !== 'saisie') setPanne(c.panne); else setContrats([]); return; }
    setContrats(c.donnees.contenu);
    if (s.ok) setSinistres(s.donnees.contenu);
  }, [api]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => { appeler(() => api.GET('/compagnies')).then((r) => { if (r.ok) setCompagnies(r.donnees); }); }, [api]);

  if (panne) return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!contrats) return <Chargement libelle="Chargement" />;

  const declarables = contratsDeclarables(contrats, jour);
  const declarer = (c: Contrat) => router.push({ pathname: '/sinistres/declarer', params: { contrat: c.id } });
  const surDeclarer = () => (declarables.length === 1 ? declarer(declarables[0]) : setChoisir((x) => !x));

  // Un seul appel par assureur, avec ses véhicules (auto ou moto).
  const groupes: { code: string; nom: string; tel?: string; contrats: Contrat[] }[] = [];
  for (const c of declarables) {
    const g = groupes.find((x) => x.code === c.compagnie.code);
    if (g) g.contrats.push(c);
    else groupes.push({ code: c.compagnie.code, nom: nomCourt(c.compagnie.nom), tel: compagnies.find((x) => x.code === c.compagnie.code)?.telephone, contrats: [c] });
  }
  const motoDuContrat = (id: string): boolean | null => {
    const c = contrats.find((x) => x.id === id);
    return c ? estVehiculeMoto(c.vehicule) : null;
  };

  return (
    <EcranCarte titre="Sinistres" surRetour={retour} surFermer={accueil} gap={14}>
      <View style={s.alerte}>
        <View style={s.rondTeal}><Icone nom="attention" taille={34} couleur={C.blanc} epaisseur={1.9} /></View>
        <Texte accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: '#00594F' }}>Un accident ? Un vol ?</Texte>
        <Texte style={{ fontSize: 14, textAlign: 'center' }}>Déclarez-le ici, depuis votre téléphone.</Texte>
      </View>

      {declarables.length > 0 ? (
        <Pressable testID="declarer" accessibilityRole="button" accessibilityLabel="Déclarer un sinistre. 3 étapes, avec des photos" onPress={surDeclarer}
          style={({ pressed }) => [s.declarer, pressed && { opacity: 0.9 }]}>
          <View style={s.carreClair}><Icone nom="document" taille={32} couleur={C.blanc} epaisseur={1.9} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Texte style={{ fontSize: 16, fontFamily: F.tresGras, color: C.blanc }}>Déclarer un sinistre</Texte>
            <Texte style={{ fontSize: 12, color: C.blanc }}>3 étapes, avec des photos</Texte>
          </View>
          <Icone nom="fleche" taille={22} couleur={C.blanc} epaisseur={2.6} />
        </Pressable>
      ) : (
        <View style={s.vide}>
          <Icone nom="document" taille={28} couleur={C.gris} epaisseur={1.9} />
          <Texte style={{ flex: 1, fontSize: 13, color: C.gris }}>Aucun contrat en cours : la déclaration s'ouvre avec un contrat payé.</Texte>
        </View>
      )}
      {choisir && declarables.length > 1 && (
        <View style={{ gap: 8 }}>
          <Texte accessibilityRole="header" style={s.titre}>Pour quel véhicule ?</Texte>
          {declarables.map((c) => {
            const moto = estVehiculeMoto(c.vehicule);
            return (
              <Pressable key={c.id} testID={`choisir-${c.vehicule.immatriculation}`} accessibilityRole="button"
                accessibilityLabel={`${moto ? 'Moto' : 'Voiture'} ${c.vehicule.immatriculation}, ${nomCourt(c.compagnie.nom)}`} onPress={() => declarer(c)} style={s.choix}>
                <CarreVoiture taille={40} moto={moto} />
                <View style={{ flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' }}>
                  <Plaque numero={c.vehicule.immatriculation} />
                  <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.gris }}>{`${moto ? 'Moto' : 'Voiture'} · ${nomCourt(c.compagnie.nom)}`}</Texte>
                </View>
                <Icone nom="chevron" taille={20} couleur={V3.bleu} epaisseur={2.2} />
              </Pressable>
            );
          })}
        </View>
      )}

      {sinistres.length > 0 && (
        <>
          <Texte accessibilityRole="header" style={s.titre}>Mes déclarations</Texte>
          {sinistres.map((x) => {
            const t = TYPES.find((y) => y.code === x.type) ?? TYPES[TYPES.length - 1];
            const st = STATUTS[x.statut];
            const message = dernierMessage(x);
            const moto = motoDuContrat(x.contrat.id);
            const icone = moto && x.type === 'ACCIDENT' ? 'moto' : t.icone;
            const vehicule = moto === null ? [] : [moto ? 'Moto' : 'Voiture'];
            return (
              <View key={x.id} testID={`sinistre-${x.numero}`} style={s.declaration}>
                <View style={[s.carre, { backgroundColor: t.couleur }]}><Icone nom={icone} taille={22} couleur={C.blanc} epaisseur={2} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Morceaux parties={[libelleType(x.type), ...vehicule, x.contrat.immatriculation]} style={{ fontSize: 14, fontFamily: F.tresGras }} />
                  <Morceaux parties={[dateCourte(x.date), x.numero]} style={{ fontSize: 12, color: C.gris }} />
                  {message && (
                    <View style={s.message}>
                      <Icone nom="message" taille={16} couleur={V3.bleu} epaisseur={2} />
                      <Texte style={{ flex: 1, fontSize: 12, lineHeight: 16 }}>{`${nomCourt(x.contrat.compagnie.nom)} : ${message}`}</Texte>
                    </View>
                  )}
                </View>
                <View style={[s.statut, { backgroundColor: st.fond }]}><Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: st.texte }}>{st.libelle}</Texte></View>
              </View>
            );
          })}
        </>
      )}

      {groupes.some((g) => g.tel) && (
        <View style={{ gap: 8 }}>
          <View style={{ gap: 2 }}>
            <Texte accessibilityRole="header" style={s.titre}>Besoin d'aide tout de suite ?</Texte>
            <Texte style={{ fontSize: 12, color: C.gris }}>En cas de blessé ou d'urgence, appelez votre assureur.</Texte>
          </View>
          {groupes.filter((g) => g.tel).map((g) => {
            const vehicules = g.contrats.map((c) => `${estVehiculeMoto(c.vehicule) ? 'moto' : 'voiture'} ${c.vehicule.immatriculation}`);
            return (
              <Pressable key={g.code} testID={`appeler-${g.code}`} accessibilityRole="button" accessibilityLabel={`Appeler ${g.nom}, ${vehicules.join(', ')}`}
                onPress={() => Linking.openURL(`tel:${g.tel}`)} style={({ pressed }) => [s.ligneAppel, pressed && { opacity: 0.85 }]}>
                <LogoCompagnie code={g.code} largeur={48} hauteur={36} />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{g.nom}</Texte>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {g.contrats.map((c) => (
                      <View key={c.id} style={s.puce}>
                        <Icone nom={estVehiculeMoto(c.vehicule) ? 'moto' : 'auto'} taille={16} couleur={V3.bleu} epaisseur={2} />
                        <Texte numberOfLines={1} style={{ fontSize: 12, fontFamily: F.gras, color: V3.bleu }}>{c.vehicule.immatriculation}</Texte>
                      </View>
                    ))}
                  </View>
                </View>
                <View style={s.rondAppel}><Icone nom="combine" taille={20} couleur={C.vert} epaisseur={2} /></View>
              </Pressable>
            );
          })}
        </View>
      )}
    </EcranCarte>
  );
}

const s = StyleSheet.create({
  alerte: { alignItems: 'center', gap: 10, padding: 18, borderRadius: 20, backgroundColor: '#E6F4F2' },
  rondTeal: { width: 64, height: 64, borderRadius: 32, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },
  ligneAppel: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.ligne },
  rondAppel: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.vert, alignItems: 'center', justifyContent: 'center' },
  puce: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: V3.doux, maxWidth: '100%' },
  declarer: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: C.orange },
  carreClair: { width: 56, height: 56, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  vide: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: V3.pointille },
  titre: { marginTop: 6, fontSize: 15, fontFamily: F.tresGras, color: V3.bleu },
  choix: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: C.ligne },
  declaration: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.ligne },
  message: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: V3.doux },
  carre: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statut: { height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: V3.lavande, justifyContent: 'center' },
});
