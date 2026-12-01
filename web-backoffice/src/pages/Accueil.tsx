import { Link } from 'react-router-dom';
import { useSession, voitCatalogue, voitOrganisation } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { TableauDeBord, voitTableau } from '../tableau/TableauDeBord';

export function Accueil() {
  const { etat } = useSession();
  if (etat.statut !== 'connecte') return null;
  const org = voitOrganisation(etat.moi);
  const catalogue = voitCatalogue(etat.moi);
  return (
    <>
      <h1 className="titre-page">Bienvenue</h1>
      {voitTableau(etat.moi) && <TableauDeBord compact />}
      {org ? (
        <div className="raccourcis">
          <Link to="/operateurs" className="raccourci"><Icone nom="batiment" taille={28} /><strong>Opérateurs</strong><span>Liste, création, logo</span></Link>
          <Link to="/reseaux" className="raccourci"><Icone nom="reseau" taille={28} /><strong>Réseaux</strong><span>Points de vente et agents</span></Link>
          {catalogue && <Link to="/compagnies" className="raccourci"><Icone nom="bouclier" taille={28} /><strong>Compagnies</strong><span>Fiches, logos, produits</span></Link>}
          {catalogue && <Link to="/produits" className="raccourci"><Icone nom="boite" taille={28} /><strong>Produits</strong><span>Catégories et garanties accordées</span></Link>}
        </div>
      ) : (
        <p className="aide">Votre compte n'est rattaché à aucun opérateur : aucun écran ne vous est encore ouvert.</p>
      )}
    </>
  );
}
