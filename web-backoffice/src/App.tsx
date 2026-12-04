import { Route, Routes } from 'react-router-dom';
import { Cadre } from './cadre/Cadre';
import { Promotions } from './contenus/Promotions';
import { ServiceClient } from './contenus/ServiceClient';
import { CodesPromo } from './contenus/CodesPromo';
import { Fonctionnalites, MisesAJour } from './contenus/Application';
import { TableauDeBord } from './tableau/TableauDeBord';
import { Connexions } from './statistiques/Connexions';
import { Statistiques } from './statistiques/Statistiques';
import { ClientFiche, ClientsListe } from './comptes/Clients';
import { UtilisateurFiche, UtilisateursListe } from './comptes/Utilisateurs';
import { ParametresSouscription } from './parametres/ParametresSouscription';
import { TarifsCompagnie, TarifsListe } from './tarifs/TarifsListe';
import { VersionTarif } from './tarifs/VersionTarif';
import { CompagnieFiche } from './catalogue/CompagnieFiche';
import { CompagniesListe } from './catalogue/CompagniesListe';
import { ContratFiche } from './contrats/ContratFiche';
import { ContratsListe } from './contrats/ContratsListe';
import { Generique } from './catalogue/Generique';
import { ProduitFiche, ProduitsListe } from './catalogue/Produits';
import { Accueil } from './pages/Accueil';
import { Connexion } from './pages/Connexion';
import { Introuvable } from './pages/Introuvable';
import { OperateurFiche } from './organisation/OperateurFiche';
import { OperateursListe } from './organisation/OperateursListe';
import { PaysListe } from './organisation/PaysListe';
import { ReseauFiche } from './organisation/ReseauFiche';
import { ReseauxListe } from './organisation/ReseauxListe';
import { SinistreFiche } from './sinistres/SinistreFiche';
import { SinistresListe } from './sinistres/SinistresListe';

export function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route element={<Cadre />}>
        <Route index element={<Accueil />} />
        <Route path="pays" element={<PaysListe />} />
        <Route path="operateurs" element={<OperateursListe />} />
        <Route path="operateurs/nouveau" element={<OperateurFiche key="nouveau" />} />
        <Route path="operateurs/:id" element={<OperateurFiche />} />
        <Route path="reseaux" element={<ReseauxListe />} />
        <Route path="reseaux/nouveau" element={<ReseauFiche key="nouveau" />} />
        <Route path="reseaux/:id" element={<ReseauFiche />} />
        <Route path="compagnies" element={<CompagniesListe />} />
        <Route path="compagnies/nouvelle" element={<CompagnieFiche key="nouvelle" />} />
        <Route path="compagnies/:code" element={<CompagnieFiche />} />
        <Route path="catalogue" element={<Generique />} />
        <Route path="produits" element={<ProduitsListe />} />
        <Route path="produits/:code" element={<ProduitFiche />} />
        <Route path="tarifs" element={<TarifsListe />} />
        <Route path="tarifs/versions/:id" element={<VersionTarif />} />
        <Route path="tarifs/:code" element={<TarifsCompagnie />} />
        <Route path="parametres" element={<ParametresSouscription />} />
        <Route path="contrats" element={<ContratsListe />} />
        <Route path="contrats/:id" element={<ContratFiche />} />
        <Route path="clients" element={<ClientsListe />} />
        <Route path="clients/:id" element={<ClientFiche />} />
        <Route path="utilisateurs" element={<UtilisateursListe />} />
        <Route path="utilisateurs/nouveau" element={<UtilisateurFiche key="nouveau" />} />
        <Route path="utilisateurs/:id" element={<UtilisateurFiche />} />
        <Route path="promotions" element={<Promotions />} />
        <Route path="service-client" element={<ServiceClient />} />
        <Route path="codes-promo" element={<CodesPromo />} />
        <Route path="fonctionnalites" element={<Fonctionnalites />} />
        <Route path="mises-a-jour" element={<MisesAJour />} />
        <Route path="tableau-de-bord" element={<TableauDeBord />} />
        <Route path="statistiques" element={<Statistiques />} />
        <Route path="connexions" element={<Connexions />} />
        <Route path="sinistres" element={<SinistresListe />} />
        <Route path="sinistres/:id" element={<SinistreFiche />} />
        <Route path="*" element={<Introuvable />} />
      </Route>
    </Routes>
  );
}
