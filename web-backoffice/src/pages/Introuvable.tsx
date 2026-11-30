import { Link } from 'react-router-dom';

export function Introuvable() {
  return (
    <>
      <h1 className="titre-page">Page introuvable</h1>
      <p className="aide"><Link to="/">Revenir à l'accueil</Link></p>
    </>
  );
}
