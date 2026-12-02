import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import type { components } from '../../api/schema';
import { CADRE, EcranCompte, GRIS, Pastille } from '../../compte/composants';
import { messagePanne } from '../../compte/outils';
import { MessageErreur, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { BoutonPilule, V3 } from '../../ui/v3';

type Appareil = components['schemas']['AppareilConnecte'];

/** « 2026-11-28T18:42:00Z » → « 28/11/2026, 18:42 » (heure de Dakar = UTC). */
function quand(iso: string): string {
  const d = new Date(iso);
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}, ${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`;
}

/** Appareils connectés : liste, déconnexion d'un appareil ou de tous les autres. */
export default function Appareils() {
  const api = useApi();
  const [appareils, setAppareils] = useState<Appareil[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(async () => {
    const r = await appeler(() => api.GET('/me/appareils'));
    if (r.ok) { setAppareils(r.donnees); setErreur(null); } else { setAppareils((a) => a ?? []); setErreur(messagePanne(r.panne)); }
  }, [api]);
  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  const deconnecter = async (id: string) => {
    setEnvoi(true);
    const r = await appeler(() => api.DELETE('/me/appareils/{id}', { params: { path: { id } } }));
    setEnvoi(false);
    // Déjà déconnecté entre-temps (404) : la liste rechargée le montre.
    if (!r.ok && r.panne.type === 'reseau') { setErreur(messagePanne(r.panne)); return; }
    charger();
  };
  const deconnecterAutres = async () => {
    setEnvoi(true);
    const r = await appeler(() => api.POST('/me/appareils/deconnexion-autres'));
    setEnvoi(false);
    if (!r.ok) { setErreur(messagePanne(r.panne)); return; }
    charger();
  };
  const autres = (appareils ?? []).filter((a) => !a.actuel).length;

  return (
    <EcranCompte titre="Appareils connectés" pied={
      <>
        {autres > 0 && <View style={{ flexDirection: 'row' }}><BoutonPilule testID="deconnecter-autres" libelle="DÉCONNECTER LES AUTRES" icone="sortie" desactive={envoi} surAppui={deconnecterAutres} /></View>}
        <View style={{ flexDirection: 'row' }}><BoutonPilule testID="changer-code" libelle="Changer mon code secret" icone="cadenas" ton="gris" surAppui={() => router.push('/compte/modifier-code')} /></View>
      </>
    }>
      <Texte style={{ fontSize: 14, lineHeight: 20, color: C.gris }}>Ces téléphones sont connectés à votre compte. Un appareil inconnu ? Déconnectez-le et changez votre code secret.</Texte>
      {appareils === null && <ActivityIndicator color={V3.bleu} accessibilityLabel="Chargement des appareils" />}
      {(appareils ?? []).map((a) => {
        const [modele, systeme] = (a.appareil ?? 'Appareil inconnu').split(' · ');
        return (
          <View key={a.id} testID={a.actuel ? 'cet-appareil' : `appareil-${a.id}`} style={{ borderWidth: 1, borderColor: CADRE, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pastille icone="mobile" teinte="violet" taille={44} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>{modele}</Texte>
              <Texte style={{ fontSize: 12, color: GRIS }}>{[systeme, a.actuel ? 'actif maintenant' : quand(a.derniereActivite)].filter(Boolean).join(' · ')}</Texte>
            </View>
            {a.actuel ? (
              <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#E3F5EA' }}>
                <Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: '#17663D' }}>Cet appareil</Texte>
              </View>
            ) : (
              <Pressable testID={`deconnecter-${a.id}`} accessibilityRole="button" accessibilityLabel={`Déconnecter ${modele}`} disabled={envoi} onPress={() => deconnecter(a.id)}
                style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: '#E2C4C4', justifyContent: 'center' }, pressed && { opacity: 0.8 }]}>
                <Texte style={{ fontSize: 12, fontFamily: F.tresGras, color: '#B02E2E' }}>Déconnecter</Texte>
              </Pressable>
            )}
          </View>
        );
      })}
      {erreur && <MessageErreur>{erreur}</MessageErreur>}
    </EcranCompte>
  );
}
