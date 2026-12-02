import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import type { components } from '../../api/schema';
import { EcranCompte, Groupe, GRIS, Heros } from '../../compte/composants';
import { messageInvitation, messagePanne } from '../../compte/outils';
import { Icone } from '../../ui/Icone';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

type Parrainage = components['schemas']['Parrainage'];

/**
 * Parrainer un ami : code personnel à partager. Le parrain reçoit un code promo quand son filleul
 * paie sa première souscription (rien pour le filleul).
 */
export default function Parrainer() {
  const api = useApi();
  const [p, setP] = useState<Parrainage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);

  useFocusEffect(useCallback(() => {
    appeler(() => api.GET('/me/parrainage')).then((r) => { if (r.ok) setP(r.donnees); else setErreur(messagePanne(r.panne)); });
  }, [api]));

  const partager = () => p && Share.share({ message: messageInvitation(p.code) });
  const whatsapp = () => p && Linking.openURL(`https://wa.me/?text=${encodeURIComponent(messageInvitation(p.code))}`);
  const copier = async () => {
    if (!p) return;
    await Clipboard.setStringAsync(p.code);
    setCopie(true);
  };

  return (
    <EcranCompte titre="Parrainer un ami" pied={p ? (
      <>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="partager-whatsapp" libelle="PARTAGER SUR WHATSAPP" icone="message" surAppui={whatsapp} /></View>
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="partager" libelle="Autres applications" icone="partager" ton="gris" surAppui={partager} /></View>
      </>
    ) : undefined}>
      <Heros icone="cadeau" teinte="orange" titre="Invitez vos proches"
        texte={p ? `Quand un proche paie sa première assurance avec votre code, vous recevez -${p.pourcentage} % sur les frais d'opération de votre prochain paiement.` : undefined} />
      {!p && !erreur && <ActivityIndicator color={V3.bleu} accessibilityLabel="Chargement" />}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
      {p && (
        <View style={s.code}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Texte style={{ fontSize: 12, color: GRIS }}>Mon code de parrainage</Texte>
            <Texte testID="code-parrainage" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 24, fontFamily: F.tresGras, letterSpacing: 2, color: V3.bleu }}>{p.code}</Texte>
          </View>
          <Pressable testID="copier" accessibilityRole="button" onPress={copier} style={({ pressed }) => [s.copier, pressed && { opacity: 0.85 }]}>
            <Icone nom={copie ? 'coche' : 'copier'} taille={16} couleur={V3.bleu} epaisseur={2} />
            <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>{copie ? 'Copié' : 'Copier'}</Texte>
          </Pressable>
        </View>
      )}
      {p && p.filleuls.length > 0 && (
        <Groupe titre="Mes filleuls" bordure>
          {p.filleuls.map((f, i) => {
            const gagne = f.statut === 'RECOMPENSE';
            const ini = `${(f.prenom ?? '?')[0] ?? '?'}${(f.initiale ?? '')[0] ?? ''}`.toUpperCase();
            return (
              <View key={i} style={s.filleul}>
                <View style={s.avatar}><Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>{ini}</Texte></View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{`${f.prenom ?? ''} ${f.initiale ?? ''}`.trim()}</Texte>
                  <Texte style={{ fontSize: 12, color: GRIS }}>{gagne ? 'Assuré : code reçu' : 'Inscrit, pas encore assuré'}</Texte>
                </View>
                <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: gagne ? '#E3F5EA' : V3.jaune }}>
                  <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: gagne ? '#17663D' : V3.jauneTexte }}>{gagne ? 'Gagné' : 'En attente'}</Texte>
                </View>
              </View>
            );
          })}
        </Groupe>
      )}
      {p && p.filleuls.length === 0 && <Texte style={{ fontSize: 13, color: C.gris, textAlign: 'center' }}>Personne n'a encore utilisé votre code.</Texte>}
    </EcranCompte>
  );
}

const s = StyleSheet.create({
  code: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: V3.pointille, borderRadius: 16, backgroundColor: '#F5F6FB' },
  copier: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: V3.lavande, flexDirection: 'row', alignItems: 'center', gap: 6 },
  filleul: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: V3.lavande, alignItems: 'center', justifyContent: 'center' },
});
