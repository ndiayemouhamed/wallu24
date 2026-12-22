import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { appeler, type Devis, type Panne } from '../../../api/client';
import { useApi } from '../../../api/ContexteApi';
import { accueil, retour } from '../../../session/navigation';
import { ajouterJours, aujourdhui, dateCourte, libelleDuree } from '../../../simulation/offres';
import { formaterMontant } from '../../../simulation/regles';
import { demandeDepuisDevis, minutesSecondes, nomBranche, nomFormule } from '../../../souscription/outils';
import { EcranPanne } from '../../../ui/EcranPanne';
import { Pastille } from '../../../ui/Garantie';
import { Icone, type NomIcone } from '../../../ui/Icone';
import { MessageErreur, Texte } from '../../../ui/composants';
import { Chargement } from '../../../ui/souscription';
import { C, F } from '../../../ui/theme';
import { BoutonPilule, EcranCarte, estVehiculeMoto, LogoCompagnie, nomCourt, Note, V3 } from '../../../ui/v3';

const ENERGIES: Record<string, string> = {
  ESSENCE: 'essence', DIESEL: 'gazole', ELECTRIQUE: 'électrique', HYBRIDE_ESSENCE: 'hybride essence', HYBRIDE_DIESEL: 'hybride gazole',
};

/** Offre d'assurance (maquette V3 « détail d'un devis ») : garanties, frais, total, puis « Payer ». */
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
  const cree = dateCourte(devis.creeLe.slice(0, 10)).slice(0, 5);

  const recalculer = async () => {
    setRecalcul(true);
    const r = await appeler(() => api.POST('/souscriptions/devis', { body: demandeDepuisDevis(devis, ajouterJours(aujourdhui(), 1)) }));
    setRecalcul(false);
    if (r.ok) router.replace(`/souscription/devis/${r.donnees.id}`); else setPanne(r.panne);
  };

  const pied = (
    <>
      <BoutonPilule libelle="FERMER" icone="fermer" ton="gris" surAppui={accueil} />
      {devis.statut === 'PAYE' && devis.contratId ? (
        <BoutonPilule libelle="MON CONTRAT" icone="bouclier" flex={1.3} surAppui={() => router.replace(`/contrats/${devis.contratId}`)} />
      ) : expire ? (
        <BoutonPilule testID="recalculer" libelle={recalcul ? 'UN INSTANT…' : 'NOUVEAU PRIX'} icone="recharger" ton="bleu" flex={1.3} desactive={recalcul} surAppui={recalculer} />
      ) : (
        <BoutonPilule testID="payer" libelle="PAYER" icone="billet" flex={1.3}
          surAppui={() => router.push(piecesManquantes > 0 ? `/souscription/pieces/${devis.id}` : `/souscription/paiement/${devis.id}`)} />
      )}
    </>
  );

  return (
    <EcranCarte titre="Offre d'assurance" surRetour={retour} surFermer={accueil} pied={pied}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LogoCompagnie code={devis.compagnie.code} largeur={56} hauteur={44} />
        <View style={{ flex: 1 }}>
          <Texte accessibilityRole="header" style={{ fontSize: 17, fontFamily: F.tresGras }}>
            {`${nomCourt(devis.compagnie.nom)} ${nomBranche(devis.vehicule)} · ${nomFormule(devis.lignes.map((l) => l.garantie.code))}`}
          </Texte>
          <Texte style={{ fontSize: 12, color: C.gris }}>{`Devis du ${dateCourte(devis.creeLe.slice(0, 10))} · ${libelleDuree(devis.dureeMois, devis.dureeJours)}`}</Texte>
        </View>
      </View>

      {devis.statut === 'PAYE' ? (
        <Note icone="bouclier" fond={V3.vertFond} couleur={C.vert} texte={C.vert}>Ce devis est payé : votre contrat est actif.</Note>
      ) : expire ? (
        <Note icone="recharger" fond={V3.jaune} couleur={V3.jauneTexte} texte={V3.jauneTexte}>
          <Texte testID="devis-expire" style={{ fontSize: 13, lineHeight: 18, color: V3.jauneTexte }}>
            {`Ce devis date du ${cree}. `}<Texte style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.jauneTexte }}>Le prix n'est plus garanti</Texte> : demandez le nouveau prix.
          </Texte>
        </Note>
      ) : (
        <Note icone="horloge" fond={V3.lavande}>
          <Texte style={{ fontSize: 13, lineHeight: 18 }}>
            {'Prix garanti encore '}<Texte testID="validite" style={{ fontSize: 13, fontFamily: F.tresGras, color: V3.bleu }}>{minutesSecondes(reste)}</Texte>
          </Texte>
        </Note>
      )}
      {panne?.type === 'saisie' && <MessageErreur>{panne.probleme.detail ?? 'Une réponse est à vérifier.'}</MessageErreur>}

      <View style={s.trait} />
      <Ligne testID="vehicule" icone={estVehiculeMoto(v) ? 'moto' : 'auto'} libelle="Véhicule" valeur={descriptionVehicule(v)} />
      <Ligne icone="calendrier" libelle="Période" valeur={`${dateCourte(devis.dateDebut)} → ${dateCourte(devis.dateFin)}`} />
      <View style={s.trait} />
      {accordees.map((l) => (
        <View key={l.garantie.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pastille code={l.garantie.code} taille={32} />
          <Texte style={{ flex: 1, fontSize: 14, fontFamily: F.demi }}>{l.garantie.libelle}</Texte>
          <Texte style={{ fontSize: 14, fontFamily: F.gras }}>{`${formaterMontant(l.montant ?? 0)} F`}</Texte>
        </View>
      ))}
      <View style={s.trait} />
      <View style={s.ligne}>
        <Texte style={{ fontSize: 14, fontFamily: F.tresGras }}>Prime nette</Texte>
        <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: V3.bleu }}>{`${formaterMontant(devis.primeNette)} F`}</Texte>
      </View>
      {devis.totalFrais > 0 && <Ligne libelle="Coût de police, taxes, FGA" valeur={`${formaterMontant(devis.totalFrais)} F`} />}
      <Ligne libelle="Frais d'opération" valeur={`${formaterMontant(devis.fraisOperation.montant)} F`} />
      {devis.remise && (
        <View testID="remise" style={s.ligne}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <Icone nom="etiquette" taille={18} couleur={C.vert} epaisseur={2} />
            <Texte style={{ flexShrink: 1, fontSize: 14, fontFamily: F.gras, color: C.vert }}>{`Code ${devis.remise.code} (-${devis.remise.pourcentage} %)`}</Texte>
          </View>
          <Texte style={{ fontSize: 14, fontFamily: F.tresGras, color: C.vert }}>{`-${formaterMontant(devis.remise.montant)} F`}</Texte>
        </View>
      )}
      <View style={s.trait} />
      <View style={[s.ligne, { alignItems: 'flex-start' }]}>
        <Texte style={{ fontSize: 18, fontFamily: F.tresGras, marginTop: 6 }}>À payer</Texte>
        <View style={{ alignItems: 'flex-end' }}>
          <Texte testID="total-a-payer" style={{ fontSize: 26, fontFamily: F.tresGras, color: V3.bleu }}>{`${formaterMontant(devis.totalAPayer)} F`}</Texte>
          {!expire && devis.statut === 'VALIDE' && (
            <Texte style={{ fontSize: 12, fontFamily: F.gras, color: C.vert }}>
              {`Prix garanti jusqu'à ${new Date(devis.valideJusquA).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}
            </Texte>
          )}
        </View>
      </View>
    </EcranCarte>
  );
}

/** « DK-482-BC · essence 8 CV » ; moto (catégorie 5) : « DK-482-BC · 125 cm³ », sans carburant ni puissance fiscale. */
function descriptionVehicule(v: Devis['vehicule']): string {
  if (!estVehiculeMoto(v)) return `${v.immatriculation} · ${ENERGIES[v.energie] ?? v.energie} ${v.puissanceFiscaleCv} CV`;
  return v.cylindreeCm3 ? `${v.immatriculation} · ${v.cylindreeCm3}\u00a0cm³` : v.immatriculation;
}

function Ligne({ icone, libelle, valeur, testID }: { icone?: NomIcone; libelle: string; valeur: string; testID?: string }) {
  return (
    <View testID={testID} style={s.ligne}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icone && <Icone nom={icone} taille={18} couleur={V3.bleu} epaisseur={2} />}
        <Texte style={{ fontSize: 14, color: C.gris }}>{libelle}</Texte>
      </View>
      <Texte style={{ flexShrink: 1, fontSize: 14, fontFamily: F.demi, textAlign: 'right' }}>{valeur}</Texte>
    </View>
  );
}

const s = StyleSheet.create({
  trait: { height: 1, backgroundColor: C.ligne },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
