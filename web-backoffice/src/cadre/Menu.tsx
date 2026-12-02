import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { Moi } from '../api/client';
import { Icone } from './icones';
import { menuPour, type Groupe } from './menu';

const actif = (g: Groupe, chemin: string) => g.entrees.some((e) => e.route && (chemin === e.route || chemin.startsWith(e.route + '/')));

/**
 * Menu latéral. Un groupe à une seule entrée devient un lien direct ; les autres s'ouvrent en
 * accordéon, avec un fil vertical qui relie leurs entrées. Le groupe de la page courante est
 * ouvert et mis en évidence.
 */
export function Menu({ moi, surNavigation }: { moi: Moi; surNavigation?: () => void }) {
  const { pathname } = useLocation();
  const sections = menuPour(moi);
  const [bascules, setBascules] = useState<Record<string, boolean>>({});

  return (
    <nav className="menu" aria-label="Menu principal">
      <div className="menu-marque">
        <span className="logo" aria-label="Walloo24">Walloo<span>24</span></span>
        <span className="menu-espace">Back office</span>
      </div>
      <div className="menu-defilement">
        {sections.map((s) => (
          <div key={s.titre} className="menu-section">
            <h2 className="menu-titre">{s.titre}</h2>
            <ul className="menu-groupes">
              {s.groupes.map((g) => {
                const courant = actif(g, pathname);
                const seule = g.entrees.length === 1 ? g.entrees[0] : null;
                if (seule?.route) {
                  return (
                    <li key={g.id}>
                      <NavLink to={seule.route} className="menu-groupe menu-direct" onClick={surNavigation}>
                        <span className="menu-icone"><Icone nom={g.icone} /></span><span className="menu-libelle">{g.libelle}</span>
                      </NavLink>
                    </li>
                  );
                }
                const ouvert = bascules[g.id] ?? courant;
                const zone = `menu-${g.id}`;
                return (
                  <li key={g.id}>
                    <button type="button" className={courant ? 'menu-groupe courant' : 'menu-groupe'} aria-expanded={ouvert} aria-controls={zone}
                      onClick={() => setBascules({ ...bascules, [g.id]: !ouvert })}>
                      <span className="menu-icone"><Icone nom={g.icone} /></span>
                      <span className="menu-libelle">{g.libelle}</span>
                      <span className={ouvert ? 'chevron ouvert' : 'chevron'}><Icone nom="chevron" taille={16} /></span>
                    </button>
                    <ul id={zone} className="menu-entrees" hidden={!ouvert}>
                      {g.entrees.map((e) => (
                        <li key={e.id}>
                          {e.route ? (
                            <NavLink to={e.route} className="menu-lien" onClick={surNavigation}>{e.libelle}</NavLink>
                          ) : (
                            <span className="menu-bientot">{e.libelle}<span className="pastille">bientôt</span></span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
