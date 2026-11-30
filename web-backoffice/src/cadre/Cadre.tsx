import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LIBELLES_PROFILS, useSession } from '../auth/SessionContexte';
import { Icone } from './icones';
import { Menu } from './Menu';

/** Mise en page des écrans connectés ; redirige vers la connexion sans session. */
export function Cadre() {
  const { etat, deconnecter } = useSession();
  const location = useLocation();
  if (etat.statut === 'chargement') return <p className="chargement" role="status">Chargement…</p>;
  if (etat.statut === 'deconnecte') return <Navigate to="/connexion" replace state={{ depuis: location.pathname, raison: etat.raison }} />;
  const { moi } = etat;
  const nom = moi.login ?? moi.telephone ?? 'Compte';
  const profil = moi.profils.map((p) => LIBELLES_PROFILS[p] ?? p).join(', ');
  return (
    <div className="cadre">
      <Menu moi={moi} />
      <div className="cadre-droite">
        <header className="entete">
          <div className="utilisateur">
            <span className="avatar" aria-hidden="true">{nom.slice(0, 2).toUpperCase()}</span>
            <span><strong>{nom}</strong><small>{profil}</small></span>
          </div>
          <button type="button" className="bouton secondaire petit" onClick={() => void deconnecter()}>
            <Icone nom="sortie" taille={18} />Se déconnecter
          </button>
        </header>
        <main className="contenu" id="contenu"><Outlet /></main>
      </div>
    </div>
  );
}
