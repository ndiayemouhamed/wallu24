import { accueil, retour } from '../../../session/navigation';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { appeler, type Devis, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { ajouterJours, aujourdhui, dateCourte } from '../../../simulation/offres';
import { formaterMontant } from '../../../simulation/regles';
import { demandeDepuisDevis, minutesSecondes } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { BoutonPrincipal, BoutonSecondaire, EnteteSimple, MessageErreur, Pied, Texte } from '../../../ui/composants';
import { Chargement, Encart, LigneMontant } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';

const ENERGIES: Record<string, string> = {
  ESSENCE: 'essence', DIESEL: 'gazole', ELECTRIQUE: 'électrique', HYBRIDE_ESSENCE: 'hybride essence', HYBRIDE_DIESEL: 'hybride gazole',
};

/** Détail du devis (maquette V3 Devis) : garanties, frais, total, puis « Payer ». */
export default function DetailDevis() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useApi();
  const [devis, setDevis] = useState<Devis | null>(null);
  const [panne, setPanne] = useState<Panne | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [recalcul, setRecalcul] = useState(false);

  const charger = useCallback(async () => {
    setPanne(null);
    const r = await appeler(() => api.GET('/souscriptions/devis/{id}', { params: { path: { id } } }));
    if (r.ok) setDevis(r.donnees); else setPanne(r.panne);
  }, [api, id]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (panne && panne.type !== 'saisie') return <EcranPanne panne={panne} surReessayer={charger} surRevenir={retour} />;
  if (!devis) return <Chargement libelle="Chargement du devis" />;

  const reste = Date.parse(devis.valideJusquA) - maintenant;
  const expire = devis.statut === 'EXPIRE' || (devis.statut === 'VALIDE' && reste <= 0);
  const accordees = devis.lignes.filter((l) => l.statut === 'ACCORDEE');
  const v = devis.vehicule;
  const piecesManquantes = devis.piecesRequises.filter((p) => !devis.piecesDeposees.includes(p)).length;

  const recalculer = async () => {
    setRecalcul(true);
    const r = await appeler(() => api.POST('/souscriptions/devis', { body: demandeDepuisDevis(devis, ajouterJours(aujourdhui(), 1)) }));
    setRecalcul(false);
    if (r.ok) router.replace(`/souscription/devis/${r.donnees.id}`); else setPanne(r.panne);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blanc }}>
      <EnteteSimple titre="Offre d'assurance" surRetour={retour} surAccueil={accueil} />
      <ScrollView contentContainerStyle={s.contenu}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={s.logo}><Texte style={{ fontSize: 11, fontFamily: F.tresGras, color: C.bleu }}>{devis.compagnie.code}</Texte></View>
          <View style={{ flex: 1 }}>
            <Texte accessibilityRole="header" style={{ fontSize: 20, fontFamily: F.tresGras, color: C.bleu }}>{devis.compagnie.nom}</Texte>
            <Texte style={{ fontSize: 13, color: C.gris }}>{`Auto · ${devis.dureeMois} mois`}</Texte>
          </View>
        </View>

        {devis.statut === 'PAYE' ? (
          <Encart icone="bouclier" couleur={C.vert} fond="#EFFFE6"><Texte style={{ fontSize: 13, fontFamily: F.gras, color: C.vert }}>Ce devis est payé : votre contrat est actif.</Texte></Encart>
        ) : expire ? (
          <Encart icone="horloge" couleur="#6B4E00" fond="#FFF4D6">
            <Texte testID="devis-expire" style={{ fontSize: 13, lineHeight: 18, color: '#6B4E00' }}>Le prix n'est plus garanti. Recalculez-le : il peut avoir changé.</Texte>
          </Encart>
        ) : (
          <Encart icone="horloge">
            <Texte style={{ fontSize: 13, lineHeight: 18, color: C.gris }}>
              {'Prix garanti encore '}<Texte testID="validite" style={{ fontSize: 13, fontFamily: F.tresGras, color: C.bleu }}>{minutesSecondes(reste)}</Texte>
            </Texte>
          </Encart>
        )}
        {panne?.type === 'saisie' && <MessageErreur>{panne.probleme.detail ?? 'Une réponse est à vérifier.'}</MessageErreur>}

        <View style={s.bloc}>
          <LigneMontant libelle="Véhicule" valeur={`${v.immatriculation} · ${ENERGIES[v.energie] ?? v.energie} ${v.puissanceFiscaleCv} CV`} />
          <LigneMontant libelle="Période" valeur={`${dateCourte(devis.dateDebut)} → ${dateCourte(devis.dateFin)}`} />
        </View>
        <View style={s.bloc}>
          {accordees.map((l) => <LigneMontant key={l.garantie.code} libelle={l.garantie.libelle} valeur={`${formaterMontant(l.montant ?? 0)} F`} />)}
          <View style={s.trait} />
          <LigneMontant libelle="Prime nette" valeur={`${formaterMontant(devis.primeNette)} F`} />
          {devis.totalFrais > 0 && <LigneMontant libelle="Coût de police, taxes, FGA" valeur={`${formaterMontant(devis.totalFrais)} F`} />}
          <LigneMontant libelle="Frais d'opération" valeur={`${formaterMontant(devis.fraisOperation.montant)} F`} />
          <View style={s.trait} />
          <LigneMontant fort libelle="À payer" valeur={`${formaterMontant(devis.totalAPayer)} F`} testID="total-a-payer" />
        </View>
      </ScrollView>
      <Pied>
        {devis.statut === 'PAYE' && devis.contratId ? (
          <BoutonPrincipal libelle="Voir mon contrat" icone="bouclier" surAppui={() => router.replace(`/contrats/${devis.contratId}`)} />
        ) : expire ? (
          <BoutonPrincipal testID="recalculer" libelle={recalcul ? 'Un instant…' : 'Recalculer le prix'} icone="calendrier" desactive={recalcul} surAppui={recalculer} />
        ) : (
          <BoutonPrincipal testID="payer" libelle="Payer" icone="fleche"
            surAppui={() => router.push(piecesManquantes > 0 ? `/souscription/pieces/${devis.id}` : `/souscription/paiement/${devis.id}`)} />
        )}
        <BoutonSecondaire libelle="Fermer" icone="fermer" surAppui={() => accueil()} />
      </Pied>
    </View>
  );
}

const s = StyleSheet.create({
  contenu: { padding: 20, gap: 14 },
  logo: { width: 64, height: 48, borderRadius: 12, borderWidth: 1, borderColor: C.ligne, backgroundColor: '#F4F6FF', alignItems: 'center', justifyContent: 'center' },
  bloc: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: C.ligne },
  trait: { height: 1, backgroundColor: C.ligne, marginVertical: 4 },
});
