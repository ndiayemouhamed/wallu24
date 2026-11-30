import { Route, Routes } from 'react-router-dom';
import { Cadre } from './cadre/Cadre';
import { Accueil } from './pages/Accueil';
import { Connexion } from './pages/Connexion';
import { Introuvable } from './pages/Introuvable';
import { Provisoire } from './pages/Provisoire';

export function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route element={<Cadre />}>
        <Route index element={<Accueil />} />
        <Route path="operateurs" element={<Provisoire titre="Opérateurs" />} />
        <Route path="reseaux" element={<Provisoire titre="Réseaux" />} />
        <Route path="*" element={<Introuvable />} />
      </Route>
    </Routes>
  );
}
