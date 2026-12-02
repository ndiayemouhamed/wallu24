import { router } from 'expo-router';
import { AvisBientot, EcranCompte, Groupe, Heros, Ligne } from '../../compte/composants';

/**
 * Service client. Le numéro, le WhatsApp et les horaires seront réglés au back office
 * (prochaine PR) ; en attendant, les trois moyens de contact sont marqués « Bientôt ».
 */
export default function ServiceClient() {
  return (
    <EcranCompte titre="Service client">
      <Heros icone="combine" teinte="turquoise" titre="Comment vous aider ?" texte="Un conseiller Walloo24 vous répond." />
      <Groupe bordure>
        <Ligne icone="combine" teinte="turquoise" titre="Appeler" />
        <Ligne icone="message" teinte="vert" titre="Écrire sur WhatsApp" />
        <Ligne icone="rappel" teinte="bleu" titre="Être rappelé" sousTitre="Un conseiller vous appelle" />
      </Groupe>
      <AvisBientot>Le numéro du service client et ses horaires seront bientôt affichés ici.</AvisBientot>
      <Groupe bordure>
        <Ligne testID="lien-faq" icone="question" teinte="turquoise" titre="Questions fréquentes" surAppui={() => router.push('/compte/faq')} />
        <Ligne testID="lien-sinistre" icone="attention" teinte="rouge" couleurTitre="#8A1F1F" titre="Un accident ? Déclarer un sinistre" surAppui={() => router.push('/sinistres')} />
      </Groupe>
    </EcranCompte>
  );
}
