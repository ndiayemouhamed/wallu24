import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking } from 'react-native';
import { appeler } from '../../api/client';
import { useApi } from '../../api/ContexteApi';
import type { components } from '../../api/schema';
import { AvisBientot, EcranCompte, Groupe, Heros, Ligne } from '../../compte/composants';
import { lienWhatsapp } from '../../compte/outils';
import { useSession } from '../../session/ContexteSession';
import { numeroLisible } from '../../session/telephone';
import { Note, V3 } from '../../ui/v3';
import { Texte } from '../../ui/composants';

type Assistance = components['schemas']['Assistance'];

/**
 * Service client : appel, WhatsApp et demande de rappel (message WhatsApp prérempli avec le numéro
 * du client). Coordonnées et horaires réglés dans le back office (Paramètres › Service client).
 */
export default function ServiceClient() {
  const api = useApi();
  const { etat } = useSession();
  const [assistance, setAssistance] = useState<Assistance | null | undefined>(undefined);
  useEffect(() => {
    appeler(() => api.GET('/assistance')).then((r) => setAssistance(r.ok ? r.donnees : null));
  }, [api]);

  const monNumero = numeroLisible(etat.statut === 'connecte' ? etat.moi.telephone : null);
  const tel = assistance?.telephone;
  const wa = assistance?.whatsapp;
  const rien = assistance !== undefined && !tel && !wa;

  return (
    <EcranCompte titre="Service client">
      <Heros icone="combine" teinte="turquoise" titre="Comment vous aider ?" texte="Un conseiller Walloo24 vous répond." />
      {assistance === undefined ? <ActivityIndicator color={V3.bleu} accessibilityLabel="Chargement" /> : (
        <Groupe bordure>
          <Ligne testID="appeler" icone="combine" teinte="turquoise" titre="Appeler" sousTitre={tel ? numeroLisible(tel) : undefined}
            surAppui={tel ? () => Linking.openURL(`tel:${tel}`) : undefined} />
          <Ligne testID="whatsapp" icone="message" teinte="vert" titre="Écrire sur WhatsApp" sousTitre={wa ? 'Réponse par message' : undefined}
            surAppui={wa ? () => Linking.openURL(lienWhatsapp(wa, 'Bonjour Walloo24, ')) : undefined} />
          <Ligne testID="rappel" icone="rappel" teinte="bleu" titre="Être rappelé" sousTitre="Un conseiller vous appelle"
            surAppui={wa ? () => Linking.openURL(lienWhatsapp(wa, `Bonjour Walloo24, pouvez-vous me rappeler${monNumero ? ` au ${monNumero}` : ''} ? Merci.`)) : undefined} />
        </Groupe>
      )}
      {assistance?.horaires && (
        <Note icone="horloge" couleur="#5B5F6E">
          <Texte testID="horaires" style={{ fontSize: 13, lineHeight: 18 }}>{`Ouvert ${assistance.horaires}`}</Texte>
        </Note>
      )}
      {rien && <AvisBientot>Le numéro du service client sera bientôt affiché ici.</AvisBientot>}
      <Groupe bordure>
        <Ligne testID="lien-faq" icone="question" teinte="turquoise" titre="Questions fréquentes" surAppui={() => router.push('/compte/faq')} />
        <Ligne testID="lien-sinistre" icone="attention" teinte="rouge" couleurTitre="#8A1F1F" titre="Un accident ? Déclarer un sinistre" surAppui={() => router.push('/sinistres')} />
      </Groupe>
    </EcranCompte>
  );
}
