import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Icone } from '../cadre/icones';

type PropsChamp = { libelle: string; erreur?: string; aide?: string; obligatoire?: boolean; large?: boolean };

/** Champ de saisie avec libellé, aide et erreur reliées pour les lecteurs d'écran. */
export function Champ({ libelle, erreur, aide, obligatoire, large, ...input }: PropsChamp & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const decrit = [aide && `${id}-aide`, erreur && `${id}-err`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={large ? 'champ pleine-largeur' : 'champ'}>
      <label htmlFor={id}>{libelle}{obligatoire && <span aria-hidden="true"> *</span>}</label>
      <input id={id} {...input} required={obligatoire} aria-invalid={erreur ? true : undefined} aria-describedby={decrit}
        className={erreur ? 'invalide' : undefined} />
      {aide && <span id={`${id}-aide`} className="aide-champ">{aide}</span>}
      {erreur && <span id={`${id}-err`} className="erreur-champ">{erreur}</span>}
    </div>
  );
}

export function Liste({ libelle, erreur, obligatoire, children, ...select }: PropsChamp & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  const id = useId();
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}{obligatoire && <span aria-hidden="true"> *</span>}</label>
      <select id={id} {...select} required={obligatoire} aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur ? `${id}-err` : undefined}>{children}</select>
      {erreur && <span id={`${id}-err`} className="erreur-champ">{erreur}</span>}
    </div>
  );
}

export function Alerte({ children, type = 'erreur' }: { children: ReactNode; type?: 'erreur' | 'succes' }) {
  return (
    <div role={type === 'erreur' ? 'alert' : 'status'} className={type === 'erreur' ? 'alerte' : 'alerte succes'}>
      <Icone nom={type === 'erreur' ? 'alerte' : 'coche'} />
      <span>{children}</span>
    </div>
  );
}

export function BadgeStatut({ statut }: { statut: 'ACTIF' | 'INACTIF' }) {
  return <span className={statut === 'ACTIF' ? 'badge actif' : 'badge inactif'}>{statut === 'ACTIF' ? 'Actif' : 'Inactif'}</span>;
}

export function Pagination({ page, totalPages, total, surPage }: { page: number; totalPages: number; total: number; surPage: (p: number) => void }) {
  return (
    <nav className="pagination" aria-label="Pagination">
      <span>{total} résultat{total > 1 ? 's' : ''} · page {totalPages === 0 ? 0 : page + 1} sur {totalPages}</span>
      <span className="pagination-boutons">
        <button type="button" className="bouton secondaire petit" disabled={page <= 0} onClick={() => surPage(page - 1)}>Précédent</button>
        <button type="button" className="bouton secondaire petit" disabled={page + 1 >= totalPages} onClick={() => surPage(page + 1)}>Suivant</button>
      </span>
    </nav>
  );
}

export function Initiales({ nom }: { nom: string }) {
  const lettres = nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase();
  return <span className="initiales" aria-hidden="true">{lettres}</span>;
}

export function Carte({ titre, children }: { titre: string; children: ReactNode }) {
  return <section className="carte"><h2 className="titre-carte">{titre}</h2>{children}</section>;
}

export function Definitions({ lignes }: { lignes: [string, ReactNode][] }) {
  return <dl className="definitions">{lignes.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
}
