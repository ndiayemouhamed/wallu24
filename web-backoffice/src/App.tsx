import { Route, Routes } from 'react-router-dom';
import { Cadre } from './cadre/Cadre';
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
        <Route path="contrats" element={<ContratsListe />} />
        <Route path="contrats/:id" element={<ContratFiche />} />
        <Route path="sinistres" element={<SinistresListe />} />
        <Route path="sinistres/:id" element={<SinistreFiche />} />
        <Route path="*" element={<Introuvable />} />
      </Route>
    </Routes>
  );
}
