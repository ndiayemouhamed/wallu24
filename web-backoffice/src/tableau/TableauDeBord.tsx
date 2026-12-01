import { useState } from 'react';
import type { Moi } from '../api/client';
import { estPlateforme, useSession } from '../auth/SessionContexte';
import { useChargement } from '../commun/useListe';
import { montantFcfa } from '../tarifs/modeleRc';

const MOYENS: Record<string, string> = { WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', FREE_MONEY: 'Free Money', CARTE: 'Carte bancaire' };
/** Analyse et reporting (44ar) pour un opérateur ; la plateforme voit tout. */
export const voitTableau = (moi: Moi) => estPlateforme(moi) || (!!moi.operateurId && moi.permissions.includes('44ar'));

const jour = (decalage = 0) => {
  const d = new Date(Date.now() + decalage * 86_400_000);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Africa/Dakar' });
};

/** Tableau de bord (BO-T12) : ventes, contrats actifs, paiements du jour. */
export function TableauDeBord({ compact = false }: { compact?: boolean }) {
  const { api } = useSession();
  const [periode, setPeriode] = useState<7 | 30 | 90>(30);
  const { donnees, chargement } = useChargement(async () => (await api.client.GET('/tableau-de-bord', {
    params: { query: { du: jour(-(periode - 1)), au: jour() } } })).data, String(periode));
  if (!donnees) return <p className="aide" aria-busy={chargement}>Chargement du tableau de bord…</p>;
  const p = donnees.paiementsDuJour;
  const max = Math.max(1, ...donnees.parJour.map((j) => j.montant));
  const maxCie = Math.max(1, ...donnees.parCompagnie.map((c) => c.montant));

  return (
    <section aria-labelledby="titre-tableau" className="tableau-de-bord">
      <div className="entete-page">
        <h2 id="titre-tableau" className={compact ? 'titre-carte' : 'titre-page'}>Tableau de bord</h2>
        <div role="group" aria-label="Période" className="segments">
          {([7, 30, 90] as const).map((n) => <button key={n} type="button" aria-pressed={periode === n} onClick={() => setPeriode(n)}>{n} jours</button>)}
        </div>
      </div>
      <div className="indicateurs">
        <div className="indicateur"><span>Ventes sur {periode} jours</span><strong>{montantFcfa(donnees.ventes.montant)}</strong><small>{donnees.ventes.nombre} contrat{donnees.ventes.nombre > 1 ? 's' : ''}</small></div>
        <div className="indicateur"><span>Ventes du jour</span><strong>{montantFcfa(donnees.ventesDuJour.montant)}</strong><small>{donnees.ventesDuJour.nombre} contrat{donnees.ventesDuJour.nombre > 1 ? 's' : ''}</small></div>
        <div className="indicateur"><span>Contrats actifs</span><strong>{donnees.contratsActifs.toLocaleString('fr-FR')}</strong><small>aujourd'hui</small></div>
        <div className="indicateur"><span>Paiements du jour</span><strong>{p.confirmes} / {p.total}</strong>
          <small>confirmés · {p.enAttente} en attente · {p.echoues} échoué{p.echoues > 1 ? 's' : ''}{p.rembourses > 0 && ` · ${p.rembourses} remboursé${p.rembourses > 1 ? 's' : ''}`}</small></div>
      </div>
      <div className="deux-colonnes">
        <div className="carte">
          <h3 className="titre-carte">Ventes par jour</h3>
          {donnees.parJour.length === 0 ? <p className="aide">Aucune vente sur la période.</p> : (
            <ul className="barres" aria-label="Montant des ventes par jour">
              {donnees.parJour.map((j) => (
                <li key={j.jour}><span>{new Date(j.jour + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
                  <span className="barre"><span style={{ width: `${(j.montant / max) * 100}%` }} /></span><span className="chiffres">{montantFcfa(j.montant)}</span></li>
              ))}
            </ul>
          )}
        </div>
        <div className="carte">
          <h3 className="titre-carte">Par compagnie</h3>
          {donnees.parCompagnie.length === 0 ? <p className="aide">Aucune vente sur la période.</p> : (
            <ul className="barres" aria-label="Ventes par compagnie">
              {donnees.parCompagnie.map((c) => (
                <li key={c.compagnie}><span>{c.nom}</span><span className="barre"><span style={{ width: `${(c.montant / maxCie) * 100}%` }} /></span>
                  <span className="chiffres">{montantFcfa(c.montant)} · {c.nombre}</span></li>
              ))}
            </ul>
          )}
          {p.parMoyen.length > 0 && <>
            <h3 className="titre-carte">Paiements du jour par moyen</h3>
            <ul className="liste-simple">{p.parMoyen.map((m) => <li key={m.moyen}><span className="ligne-libelle">{MOYENS[m.moyen] ?? m.moyen}</span><span className="chiffres">{m.nombre} · {montantFcfa(m.montant)}</span></li>)}</ul>
          </>}
        </div>
      </div>
    </section>
  );
}
