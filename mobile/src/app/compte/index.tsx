import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSession } from '../../session/ContexteSession';
import { Icone } from '../../ui/Icone';
import { BoutonSecondaire, EnteteSimple, Texte } from '../../ui/composants';
import { C, F } from '../../ui/theme';

/** Mon compte : identité et déconnexion. */
export default function MonCompte() {
  const { etat, deconnecter } = useSession();
  const moi = etat.statut === 'connecte' ? etat.moi : null;
  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Mon compte" surRetour={() => router.back()} />
      <View style={s.contenu}>
        <View style={s.avatar}><Icone nom="personne" taille={48} couleur={C.blanc} epaisseur={1.8} /></View>
        <Texte accessibilityRole="header" style={s.nom}>{moi ? `${moi.prenom ?? ''} ${moi.nom ?? ''}`.trim() || 'Mon compte' : 'Mon compte'}</Texte>
        {moi?.telephone && <Texte style={{ fontSize: 16, color: C.gris }}>{moi.telephone}</Texte>}
        <View style={{ alignSelf: 'stretch', marginTop: 'auto' }}>
          <BoutonSecondaire testID="deconnexion" libelle="Se déconnecter" icone="retour" surAppui={async () => { await deconnecter(); router.dismissAll(); }} />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { flex: 1, alignItems: 'center', padding: 24, gap: 10 },
  avatar: { marginTop: 24, width: 96, height: 96, borderRadius: 48, backgroundColor: C.bleu, alignItems: 'center', justifyContent: 'center' },
  nom: { fontSize: 24, fontFamily: F.tresGras, color: C.bleu, textAlign: 'center' },
});
