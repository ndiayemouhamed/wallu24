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
import { EcranCarte, LogoCompagnie, nomCourt, Plaque, V3 } from '../../ui/v3';

const TEAL = '#00796F';
/** Sinistres (maquette V3 « Accueil › Sinistres ») : appeler l'assureur, déclarer, mes déclarations. */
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

  return (
    <EcranCarte titre="Sinistres" surRetour={retour} surFermer={accueil} gap={14}>
      <View style={s.alerte}>
        <View style={s.rondTeal}><Icone nom="sinistres" taille={36} couleur={C.blanc} epaisseur={1.8} /></View>
        <Texte accessibilityRole="header" style={{ fontSize: 18, fontFamily: F.tresGras, color: '#00594F' }}>Un accident ? Un vol ?</Texte>
        <Texte style={{ fontSize: 14, textAlign: 'center' }}>Appelez votre assureur, puis déclarez-le ici.</Texte>
      </View>

      {declarables.map((c) => {
        const tel = compagnies.find((x) => x.code === c.compagnie.code)?.telephone;
        return (
          <Pressable key={c.id} testID={`appeler-${c.vehicule.immatriculation}`} accessibilityRole="button" disabled={!tel}
            accessibilityLabel={tel ? `Appeler ${nomCourt(c.compagnie.nom)}, ${c.vehicule.immatriculation}` : `${nomCourt(c.compagnie.nom)}, ${c.vehicule.immatriculation}`}
            onPress={() => tel && Linking.openURL(`tel:${tel}`)} style={s.ligneAppel}>
            <LogoCompagnie code={c.compagnie.code} largeur={56} hauteur={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Texte style={{ fontSize: 15, fontFamily: F.tresGras }}>{nomCourt(c.compagnie.nom)}</Texte>
              <Texte style={{ fontSize: 12, color: C.gris }}>{c.vehicule.immatriculation}</Texte>
            </View>
            {tel && <View style={s.rondVert}><Icone nom="combine" taille={26} couleur={C.blanc} epaisseur={2} /></View>}
          </Pressable>
        );
      })}

      {declarables.length > 0 ? (
        <Pressable testID="declarer" accessibilityRole="button" accessibilityLabel="Déclarer un sinistre. 3 étapes, avec des photos" onPress={surDeclarer}
          style={({ pressed }) => [s.declarer, pressed && { opacity: 0.9 }]}>
          <View style={s.carreClair}><Icone nom="document" taille={32} couleur={C.blanc} epaisseur={1.9} /></View>
          <View style={{ flex: 1, gap: 4 }}>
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
          {declarables.map((c) => (
            <Pressable key={c.id} testID={`choisir-${c.vehicule.immatriculation}`} accessibilityRole="button"
              accessibilityLabel={`${c.vehicule.immatriculation}, ${nomCourt(c.compagnie.nom)}`} onPress={() => declarer(c)} style={s.choix}>
              <Plaque numero={c.vehicule.immatriculation} />
              <Texte style={{ flex: 1, fontSize: 13, fontFamily: F.gras, color: C.gris }}>{nomCourt(c.compagnie.nom)}</Texte>
              <Icone nom="chevron" taille={20} couleur={V3.bleu} epaisseur={2.2} />
            </Pressable>
          ))}
        </View>
      )}

      {sinistres.length > 0 && (
        <>
          <Texte accessibilityRole="header" style={s.titre}>Mes déclarations</Texte>
          {sinistres.map((x) => {
            const t = TYPES.find((y) => y.code === x.type) ?? TYPES[TYPES.length - 1];
            const st = STATUTS[x.statut];
            const message = dernierMessage(x);
            return (
              <View key={x.id} testID={`sinistre-${x.numero}`} style={s.declaration}>
                <View style={[s.carre, { backgroundColor: t.couleur }]}><Icone nom={t.icone} taille={22} couleur={C.blanc} epaisseur={2} /></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Morceaux parties={[libelleType(x.type), x.contrat.immatriculation]} style={{ fontSize: 14, fontFamily: F.tresGras }} />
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
    </EcranCarte>
  );
}


const s = StyleSheet.create({
  alerte: { alignItems: 'center', gap: 10, padding: 18, borderRadius: 20, backgroundColor: '#E6F4F2' },
  rondTeal: { width: 64, height: 64, borderRadius: 32, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },
  ligneAppel: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.ligne },
  rondVert: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.vert, alignItems: 'center', justifyContent: 'center' },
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
