import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOND, Groupe, GRIS, Ligne } from '../../compte/composants';
import { biometrieActivee, biometrieDisponible, desactiverBiometrie, nomBiometrie } from '../../session/biometrie';
import { useSession } from '../../session/ContexteSession';
import { numeroLisible } from '../../session/telephone';
import { Icone } from '../../ui/Icone';
import { Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';
import { V3 } from '../../ui/v3';
import { VERSION_APP } from '../../application/nouveautes';

/** Paramètres du compte (onglet Profil) : partager, assistance, sécurité, déconnexion. */
export default function Parametres() {
  const { etat } = useSession();
  const marges = useSafeAreaInsets();
  const moi = etat.statut === 'connecte' ? etat.moi : null;
  const prenom = moi?.prenom?.trim() ?? '';
  const nomComplet = `${prenom} ${(moi?.nom ?? '').toUpperCase()}`.trim() || 'Mon compte';
  const initiales = ((prenom[0] ?? '') + (moi?.nom?.[0] ?? '')).toUpperCase();
  const numero = numeroLisible(moi?.telephone);
  const version = VERSION_APP;
  const bio = useBiometrie(moi?.telephone);
  const aller = (cible: Parameters<typeof router.push>[0]) => () => router.push(cible);

  return (
    <View style={{ flex: 1, backgroundColor: FOND }}>
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(marges.bottom, 16) + 12 }}>
        <View style={[s.bandeau, { paddingTop: marges.top + 8 }]}>
          <Pressable testID="retour" accessibilityRole="button" accessibilityLabel="Retour" onPress={() => router.back()} style={s.bouton}>
            <Icone nom="retour" taille={24} couleur={C.blanc} epaisseur={2.2} />
          </Pressable>
          <Texte accessibilityRole="header" style={s.titre}>Paramètres</Texte>
          <View style={s.bouton} />
        </View>

        <View style={s.corps}>
          <View style={s.profil}>
            <View style={s.avatar}>
              {initiales ? <Texte style={{ color: C.blanc, fontFamily: F.tresGras, fontSize: 18 }}>{initiales}</Texte> : <Icone nom="personne" taille={28} couleur={C.blanc} epaisseur={1.8} />}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Texte style={{ fontSize: 17, fontFamily: F.tresGras }}>{nomComplet}</Texte>
              {numero ? <Texte style={{ fontSize: 13, color: GRIS }}>{moi?.telephone?.startsWith('+221') ? `+221 ${numero}` : numero}</Texte> : null}
            </View>
          </View>

          <Groupe titre="Partager">
            <Ligne testID="ligne-parrainage" icone="partager" teinte="orange" titre="Parrainer un ami" surAppui={aller('/compte/parrainage')} />
            <Ligne testID="ligne-code-promo" icone="cadeau" teinte="orange" titre="Utiliser un code promo" surAppui={aller('/compte/code-promo')} />
          </Groupe>

          <Groupe titre="Assistance">
            <Ligne testID="ligne-service-client" icone="combine" teinte="turquoise" titre="Contacter le service client" sousTitre="Appel ou WhatsApp" surAppui={aller('/compte/service-client')} />
            <Ligne testID="ligne-faq" icone="question" teinte="turquoise" titre="Questions fréquentes" surAppui={aller('/compte/faq')} />
          </Groupe>

          <Groupe titre="Sécurité">
            <Ligne testID="ligne-modifier-code" icone="cadenas" teinte="violet" titre="Modifier le code secret" surAppui={aller('/compte/modifier-code')} />
            <Ligne testID="ligne-biometrie" icone="empreinte" teinte="violet" titre={bio.nom} sousTitre="Se connecter sans taper le code"
              surAppui={bio.disponible ? (bio.active ? bio.desactiver : aller('/compte/biometrie')) : undefined}
              coche={bio.disponible ? bio.active : undefined} inactif="indisponible sur ce téléphone"
              droite={bio.disponible ? <Interrupteur actif={bio.active} /> : <Pastille texte="Indisponible" />} />
            <Ligne testID="ligne-appareils" icone="mobile" teinte="violet" titre="Appareils connectés" surAppui={aller('/compte/appareils')} />
          </Groupe>

          <Groupe>
            <Ligne testID="ligne-deconnexion" icone="sortie" teinte="rouge" couleurTitre="#B02E2E" titre="Se déconnecter" sousTitre={numero || undefined}
              surAppui={aller('/compte/deconnexion')} droite={<View />} />
          </Groupe>

          <View style={s.pied}>
            <Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>Walloo24</Texte>
            {version && <Texte style={{ fontSize: 12, color: GRIS }}>Version {version}</Texte>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: 8 }}>
              <Lien testID="lien-conditions" libelle="Conditions générales" surAppui={aller('/compte/conditions')} />
              <Texte aria-hidden style={{ fontSize: 12, color: GRIS }}>|</Texte>
              <Lien testID="lien-confidentialite" libelle="Confidentialité" surAppui={aller('/compte/confidentialite')} />
            </View>
            <Lien testID="lien-supprimer" libelle="Supprimer mon compte" couleur="#B02E2E" surAppui={aller('/compte/supprimer')} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** État de Face ID / empreinte sur ce téléphone, relu à chaque retour sur l'écran. */
function useBiometrie(telephone?: string | null) {
  const [etat, setEtat] = useState({ disponible: false, active: false, nom: 'Face ID / empreinte' });
  const relire = useCallback(async () => {
    const [disponible, numero, nom] = await Promise.all([biometrieDisponible(), biometrieActivee(), nomBiometrie()]);
    setEtat({ disponible, active: !!numero && numero === telephone, nom: disponible ? nom : 'Face ID / empreinte' });
  }, [telephone]);
  useFocusEffect(useCallback(() => { relire(); }, [relire]));
  return { ...etat, desactiver: async () => { await desactiverBiometrie(); relire(); } };
}

/** Interrupteur affiché (la ligne entière est le bouton). */
function Interrupteur({ actif }: { actif: boolean }) {
  return (
    <View style={{ width: 48, height: 28, borderRadius: 14, padding: 2, backgroundColor: actif ? '#1E9E5A' : '#C9CCD6', alignItems: actif ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.blanc }} />
    </View>
  );
}

function Pastille({ texte }: { texte: string }) {
  return <View style={{ height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#EEF0F6', justifyContent: 'center' }}><Texte style={{ fontSize: 11, fontFamily: F.gras, color: GRIS }}>{texte}</Texte></View>;
}

function Lien({ libelle, surAppui, couleur = GRIS, testID }: { libelle: string; surAppui: () => void; couleur?: string; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="link" onPress={surAppui} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Texte style={{ fontSize: 12, fontFamily: F.demi, color: couleur, textDecorationLine: 'underline' }}>{libelle}</Texte>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bandeau: { backgroundColor: V3.bleu, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 96, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  bouton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  titre: { flex: 1, color: C.blanc, fontSize: 17, fontFamily: F.tresGras, textAlign: 'center' },
  corps: { marginTop: -76, paddingHorizontal: 16, gap: 22 },
  profil: { backgroundColor: C.blanc, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, shadowColor: V3.bleu, shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  pied: { alignItems: 'center', gap: 2, paddingTop: 4 },
});
