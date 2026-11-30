import { Link } from 'react-router-dom';
import { useSession, voitOrganisation } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';

export function Accueil() {
  const { etat } = useSession();
  if (etat.statut !== 'connecte') return null;
  const org = voitOrganisation(etat.moi);
  return (
    <>
      <h1 className="titre-page">Bienvenue</h1>
      {org ? (
        <div className="raccourcis">
          <Link to="/operateurs" className="raccourci"><Icone nom="batiment" taille={28} /><strong>Opérateurs</strong><span>Liste, création, logo</span></Link>
          <Link to="/reseaux" className="raccourci"><Icone nom="reseau" taille={28} /><strong>Réseaux</strong><span>Points de vente et agents</span></Link>
        </div>
      ) : (
        <p className="aide">Votre compte n'est rattaché à aucun opérateur : aucun écran ne vous est encore ouvert.</p>
      )}
    </>
  );
}
