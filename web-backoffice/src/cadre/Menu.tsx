import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { Moi } from '../api/client';
import { Icone } from './icones';
import { menuPour } from './menu';

export function Menu({ moi }: { moi: Moi }) {
  const { pathname } = useLocation();
  const sections = menuPour(moi);
  const actifInitial = sections.flatMap((s) => s.groupes).find((g) => g.entrees.some((e) => e.route && pathname.startsWith(e.route)));
  const [ouverts, setOuverts] = useState<Record<string, boolean>>(actifInitial ? { [actifInitial.id]: true } : {});

  return (
    <nav className="menu" aria-label="Menu principal">
      <div className="logo" aria-label="Walloo24">Walloo<span>24</span></div>
      {sections.map((s) => (
        <div key={s.titre} className="menu-section">
          <h2 className="menu-titre">{s.titre}</h2>
          {s.groupes.map((g) => {
            const ouvert = !!ouverts[g.id];
            const zone = `menu-${g.id}`;
            return (
              <div key={g.id}>
                <button type="button" className="menu-groupe" aria-expanded={ouvert} aria-controls={zone}
                  onClick={() => setOuverts({ ...ouverts, [g.id]: !ouvert })}>
                  <Icone nom={g.icone} /><span>{g.libelle}</span>
                  <span className={ouvert ? 'chevron ouvert' : 'chevron'}><Icone nom="chevron" taille={16} /></span>
                </button>
                {ouvert && (
                  <ul id={zone} className="menu-entrees">
                    {g.entrees.map((e) => (
                      <li key={e.id}>
                        {e.route ? (
                          <NavLink to={e.route} className="menu-lien">{e.libelle}</NavLink>
                        ) : (
                          <span className="menu-bientot">{e.libelle}<span className="pastille">bientôt</span></span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
