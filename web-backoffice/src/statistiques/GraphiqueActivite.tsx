import { useState } from 'react';
import type { components } from '../api/schema';

type Jour = components['schemas']['Statistiques']['parJour'][number];

const L = 760;
const H_COURBES = 200;
const H_BARRES = 56;
const ECART = 28;
const MARGE = { gauche: 40, droite: 12, haut: 12, bas: 24 };
const H = MARGE.haut + H_COURBES + ECART + H_BARRES + MARGE.bas;

export const SERIES = [
  { cle: 'actifs', libelle: 'Utilisateurs connectés', classe: 'serie-connectes' },
  { cle: 'visiteurs', libelle: 'Visiteurs non connectés', classe: 'serie-visiteurs' },
] as const;

/** Graduation « ronde » au-dessus du maximum : 0, 25, 50, 75, 100… */
export function graduations(max: number, n = 4): number[] {
  const brut = Math.max(1, max) / n;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= brut) ?? brut;
  return Array.from({ length: n + 1 }, (_, i) => Math.round(i * pas * 100) / 100);
}

const jourCourt = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const jourLong = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Activité par jour : utilisateurs connectés et visiteurs non connectés en courbes, nouveaux
 * inscrits en barres dessous (leurs valeurs, bien plus petites, seraient écrasées sur le même axe).
 * Le survol (souris ou clavier) donne les chiffres du jour.
 */
export function GraphiqueActivite({ jours }: { jours: Jour[] }) {
  const [survol, setSurvol] = useState<number | null>(null);
  if (jours.length === 0) return <p className="aide">Aucune donnée sur la période.</p>;

  const largeur = L - MARGE.gauche - MARGE.droite;
  const pasX = jours.length > 1 ? largeur / (jours.length - 1) : 0;
  const x = (i: number) => MARGE.gauche + (jours.length > 1 ? i * pasX : largeur / 2);
  const ticks = graduations(Math.max(...jours.map((j) => Math.max(j.actifs, j.visiteurs))));
  const maxY = ticks[ticks.length - 1];
  const y = (v: number) => MARGE.haut + H_COURBES - (v / maxY) * H_COURBES;
  const maxNouveaux = Math.max(1, ...jours.map((j) => j.nouveaux));
  const hautBarres = MARGE.haut + H_COURBES + ECART;
  const largeurBarre = Math.max(2, Math.min(18, (largeur / jours.length) * 0.6));
  const tousLes = Math.ceil(jours.length / 8);
  const chemin = (cle: 'actifs' | 'visiteurs') => jours.map((j, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(j[cle]).toFixed(1)}`).join(' ');
  const aire = (cle: 'actifs' | 'visiteurs') => `${chemin(cle)} L${x(jours.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const j = survol === null ? null : jours[survol];

  return (
    <figure className="graphique">
      <ul className="graphique-legende">
        {SERIES.map((s) => <li key={s.cle}><span className={`point-legende ${s.classe}`} />{s.libelle}</li>)}
        <li><span className="point-legende serie-nouveaux" />Nouveaux inscrits</li>
      </ul>
      <div className="graphique-zone">
        <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Activité par jour : utilisateurs connectés, visiteurs non connectés et nouveaux inscrits"
          onMouseLeave={() => setSurvol(null)}>
          {ticks.map((t) => (
            <g key={t} className="grille">
              <line x1={MARGE.gauche} x2={L - MARGE.droite} y1={y(t)} y2={y(t)} />
              <text x={MARGE.gauche - 8} y={y(t) + 4} textAnchor="end">{t.toLocaleString('fr-FR')}</text>
            </g>
          ))}
          <path d={aire('actifs')} className="aire serie-connectes" />
          {SERIES.map((s) => <path key={s.cle} d={chemin(s.cle)} className={`courbe ${s.classe}`} />)}
          <text x={MARGE.gauche - 8} y={hautBarres + 10} textAnchor="end" className="grille-texte">{maxNouveaux}</text>
          <line x1={MARGE.gauche} x2={L - MARGE.droite} y1={hautBarres + H_BARRES} y2={hautBarres + H_BARRES} className="axe" />
          {jours.map((d, i) => {
            const h = (d.nouveaux / maxNouveaux) * H_BARRES;
            return <rect key={d.jour} className="barre-nouveaux" x={x(i) - largeurBarre / 2} y={hautBarres + H_BARRES - h} width={largeurBarre} height={h} rx={2} />;
          })}
          {jours.map((d, i) => ((i % tousLes === 0 && jours.length - 1 - i >= tousLes / 2) || i === jours.length - 1) && (
            <text key={`x-${d.jour}`} x={x(i)} y={H - 6} textAnchor="middle" className="grille-texte">{jourCourt(d.jour)}</text>
          ))}
          {j && survol !== null && <>
            <line x1={x(survol)} x2={x(survol)} y1={MARGE.haut} y2={hautBarres + H_BARRES} className="repere" />
            {SERIES.map((s) => <circle key={s.cle} cx={x(survol)} cy={y(j[s.cle])} r={4.5} className={`point ${s.classe}`} />)}
          </>}
          {jours.map((d, i) => (
            <rect key={`z-${d.jour}`} x={x(i) - (pasX || largeur) / 2} y={0} width={pasX || largeur} height={H} fill="transparent"
              onMouseEnter={() => setSurvol(i)} />
          ))}
        </svg>
        {j && survol !== null && (
          <div className={survol > jours.length / 2 ? 'infobulle a-gauche' : 'infobulle'} style={{ left: `${(x(survol) / L) * 100}%` }} role="status">
            <strong>{jourLong(j.jour)}</strong>
            <span><i className="point-legende serie-connectes" />Connectés <b>{j.actifs.toLocaleString('fr-FR')}</b></span>
            <span><i className="point-legende serie-visiteurs" />Visiteurs <b>{j.visiteurs.toLocaleString('fr-FR')}</b></span>
            <span><i className="point-legende serie-nouveaux" />Nouveaux inscrits <b>{j.nouveaux.toLocaleString('fr-FR')}</b></span>
          </div>
        )}
      </div>
    </figure>
  );
}

/** CSV de l'activité par jour (séparateur « ; », BOM pour Excel). */
export function csvActivite(jours: Jour[]): string {
  const lignes = jours.map((j) => [j.jour, j.actifs, j.visiteurs, j.nouveaux].join(';'));
  return '﻿' + ['Jour;Utilisateurs connectés;Visiteurs non connectés;Nouveaux inscrits', ...lignes].join('\r\n') + '\r\n';
}
