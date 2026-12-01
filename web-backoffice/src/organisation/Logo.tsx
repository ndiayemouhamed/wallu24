import { useEffect, useRef, useState } from 'react';
import type { Probleme } from '../api/client';
import { messageErreur } from '../api/erreurs';
import { useSession } from '../auth/SessionContexte';
import { Icone } from '../cadre/icones';
import { Alerte } from '../commun/composants';

const TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
const MAX = 1024 * 1024;

type Cible = { type: 'operateurs' | 'reseaux' | 'compagnies'; id: string };
const TYPES_COMPAGNIE = ['image/png', 'image/jpeg'];

/** Aperçu, dépôt et suppression du logo (O7). Le GET demande le jeton : l'image passe par un blob. */
export function Logo({ cible, modifiable }: { cible: Cible; modifiable: boolean }) {
  const { api } = useSession();
  const [url, setUrl] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);

  async function charger() {
    const params = { params: { path: { id: cible.id } }, parseAs: 'blob' as const };
    const { data } = cible.type === 'compagnies'
      ? await api.client.GET('/catalogue/compagnies/{code}/logo', { params: { path: { code: cible.id } }, parseAs: 'blob' })
      : cible.type === 'operateurs'
        ? await api.client.GET('/operateurs/{id}/logo', params)
        : await api.client.GET('/reseaux/{id}/logo', params);
    setUrl((ancien) => {
      if (ancien) URL.revokeObjectURL(ancien);
      return data ? URL.createObjectURL(data as Blob) : null;
    });
  }

  useEffect(() => {
    void charger();
    return () => setUrl((ancien) => { if (ancien) URL.revokeObjectURL(ancien); return null; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cible.type, cible.id]);

  async function deposer(f: File) {
    setErreur(null); setMessage(null);
    const acceptes = cible.type === 'compagnies' ? TYPES_COMPAGNIE : TYPES;
    if (!acceptes.includes(f.type)) { setErreur(cible.type === 'compagnies' ? 'Format non accepté : PNG ou JPG.' : 'Format non accepté : PNG, JPG ou SVG.'); return; }
    if (f.size > MAX) { setErreur('Fichier trop lourd : 1 Mo maximum.'); return; }
    setEnvoi(true);
    const options = {
      params: { path: { id: cible.id } },
      body: f as unknown as string,
      bodySerializer: (b: unknown) => b as BodyInit,
      headers: { 'Content-Type': f.type },
    };
    const { error } = cible.type === 'compagnies'
      ? await api.client.PUT('/catalogue/compagnies/{code}/logo', { ...options, params: { path: { code: cible.id } } })
      : cible.type === 'operateurs'
        ? await api.client.PUT('/operateurs/{id}/logo', options)
        : await api.client.PUT('/reseaux/{id}/logo', options);
    setEnvoi(false);
    if (fichier.current) fichier.current.value = '';
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setMessage('Logo enregistré.');
    await charger();
  }

  async function supprimer() {
    setErreur(null); setMessage(null);
    const options = { params: { path: { id: cible.id } } };
    const { error } = cible.type === 'compagnies'
      ? await api.client.DELETE('/catalogue/compagnies/{code}/logo', { params: { path: { code: cible.id } } })
      : cible.type === 'operateurs'
        ? await api.client.DELETE('/operateurs/{id}/logo', options)
        : await api.client.DELETE('/reseaux/{id}/logo', options);
    if (error) { setErreur(messageErreur(error as Probleme)); return; }
    setMessage('Logo supprimé.');
    await charger();
  }

  return (
    <section className="carte" aria-labelledby={`logo-${cible.id}`}>
      <h2 id={`logo-${cible.id}`} className="titre-carte">Logo</h2>
      <div className="logo-zone">
        <div className="logo-apercu">
          {url ? <img src={url} alt="Logo actuel" /> : <span className="aide">Aucun logo</span>}
        </div>
        {modifiable && (
          <div className="logo-actions">
            <label className="depot">
              <Icone nom="envoi" taille={28} />
              <span className="depot-titre">{envoi ? 'Envoi…' : url ? 'Remplacer le logo' : 'Déposer un logo'}</span>
              <span className="aide">{cible.type === 'compagnies' ? 'PNG ou JPG' : 'PNG, JPG ou SVG'}, 1 Mo maximum</span>
              <input ref={fichier} type="file" accept={(cible.type === 'compagnies' ? TYPES_COMPAGNIE : TYPES).join(',')} className="visuellement-cache" disabled={envoi}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void deposer(f); }} />
            </label>
            {url && (
              <button type="button" className="bouton secondaire petit" onClick={() => void supprimer()}>
                <Icone nom="corbeille" taille={18} />Supprimer le logo
              </button>
            )}
          </div>
        )}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {message && <Alerte type="succes">{message}</Alerte>}
    </section>
  );
}
