import { Route, Routes } from 'react-router-dom';
import { Cadre } from './cadre/Cadre';
import { Accueil } from './pages/Accueil';
import { Connexion } from './pages/Connexion';
import { Introuvable } from './pages/Introuvable';
import { OperateurFiche } from './organisation/OperateurFiche';
import { OperateursListe } from './organisation/OperateursListe';
import { ReseauFiche } from './organisation/ReseauFiche';
import { ReseauxListe } from './organisation/ReseauxListe';

export function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route element={<Cadre />}>
        <Route index element={<Accueil />} />
        <Route path="operateurs" element={<OperateursListe />} />
        <Route path="operateurs/nouveau" element={<OperateurFiche key="nouveau" />} />
        <Route path="operateurs/:id" element={<OperateurFiche />} />
        <Route path="reseaux" element={<ReseauxListe />} />
        <Route path="reseaux/nouveau" element={<ReseauFiche key="nouveau" />} />
        <Route path="reseaux/:id" element={<ReseauFiche />} />
        <Route path="*" element={<Introuvable />} />
      </Route>
    </Routes>
  );
}
