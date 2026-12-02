import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LIBELLES_PROFILS, useSession } from '../auth/SessionContexte';
import { Icone } from './icones';
import { Menu } from './Menu';

/** Mise en page des écrans connectés ; redirige vers la connexion sans session. */
export function Cadre() {
  const { etat, deconnecter } = useSession();
  const location = useLocation();
  const [menuOuvert, setMenuOuvert] = useState(false);
  if (etat.statut === 'chargement') return <p className="chargement" role="status">Chargement…</p>;
  if (etat.statut === 'deconnecte') return <Navigate to="/connexion" replace state={{ depuis: location.pathname, raison: etat.raison }} />;
  const { moi } = etat;
  const nom = moi.login ?? moi.telephone ?? 'Compte';
  const profil = moi.profils.map((p) => LIBELLES_PROFILS[p] ?? p).join(', ');
  return (
    <div className={menuOuvert ? 'cadre menu-ouvert' : 'cadre'}>
      <Menu moi={moi} surNavigation={() => setMenuOuvert(false)} />
      <button type="button" className="voile" aria-label="Fermer le menu" tabIndex={-1} onClick={() => setMenuOuvert(false)} />
      <div className="cadre-droite">
        <header className="entete">
          <button type="button" className="bouton-menu" aria-label={menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOuvert}
            onClick={() => setMenuOuvert(!menuOuvert)}>
            <Icone nom="menu" taille={22} />
          </button>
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
