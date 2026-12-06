import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { memoireAppareil, type Memoire } from '../application/stockage';
import { aGarder, CLE_BROUILLON, estEtape, lireBrouillon, type Brouillon } from './brouillon';
import type { CarteGriseSimulation } from './carteGrise';
import type { Resultat } from './offres';
import { REPONSES_VIDES, type Reponses } from './regles';

type Valeur = {
  reponses: Reponses;
  modifier: (changement: Partial<Reponses>) => void;
  /** Nouvelle simulation : réponses vides, brouillon oublié. */
  recommencer: () => void;
  /** Résultats déjà calculés, par requête : changer de durée puis revenir ne rappelle pas l'API. */
  cache: Map<string, Resultat>;
  /** Simulation interrompue, gardée sur le téléphone (null : aucune, ou pas encore lue). */
  brouillon: Brouillon | null;
  /** Oublie le brouillon (devis créé, ou « × » sur la carte de l'accueil). */
  oublierBrouillon: () => void;
  /** Photos de la carte grise et champs lus, en mémoire seulement : préremplissage, puis pièces du devis. */
  carteGrise: CarteGriseSimulation | null;
  garderCarteGrise: (c: CarteGriseSimulation | null) => void;
};
const Contexte = createContext<Valeur | null>(null);

/**
 * Tests de responsivité (version web, e2e/) : Playwright pose des réponses avant le chargement
 * pour ouvrir directement les écrans de simulation. Sans effet dans l'application.
 */
function reponsesDeTest(): Partial<Reponses> | undefined {
  return Platform.OS === 'web' ? (globalThis as { __WALLOO24_REPONSES__?: Partial<Reponses> }).__WALLOO24_REPONSES__ : undefined;
}

/** Tests de responsivité (web) : carte grise déjà lue, pour l'écran « Vérifiez votre voiture ». */
function carteGriseDeTest(): CarteGriseSimulation | null {
  return Platform.OS === 'web' ? (globalThis as { __WALLOO24_CARTE_GRISE__?: CarteGriseSimulation }).__WALLOO24_CARTE_GRISE__ ?? null : null;
}

const MEMOIRE = memoireAppareil(CLE_BROUILLON);
const DELAI_ENREGISTREMENT_MS = 500;

/**
 * Réponses de la simulation, gardées d'un écran à l'autre (et après une erreur réseau), et
 * enregistrées sur le téléphone à chaque étape pour pouvoir reprendre plus tard.
 */
export function FournisseurSimulation({ children, initial = REPONSES_VIDES, memoire = MEMOIRE }: {
  children: ReactNode; initial?: Reponses; memoire?: Memoire;
}) {
  const [reponses, setReponses] = useState<Reponses>(() => ({ ...initial, ...reponsesDeTest() }));
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [carteGrise, garderCarteGrise] = useState<CarteGriseSimulation | null>(carteGriseDeTest);
  const modifier = useCallback((c: Partial<Reponses>) => setReponses((r) => ({ ...r, ...c })), []);
  const cache = useRef(new Map<string, Resultat>()).current;
  const chemin = usePathname();

  // Lecture au démarrage.
  useEffect(() => {
    let actif = true;
    memoire.lire().then((t) => { if (actif) setBrouillon((b) => b ?? lireBrouillon(t)); }).catch(() => undefined);
    return () => { actif = false; };
  }, [memoire]);

  // Enregistrement : à chaque étape de la simulation où des réponses utiles existent.
  useEffect(() => {
    if (!estEtape(chemin) || !aGarder(reponses)) return;
    const b: Brouillon = { reponses, etape: chemin, enregistreLe: new Date().toISOString() };
    const t = setTimeout(() => { setBrouillon(b); void memoire.ecrire(JSON.stringify(b)).catch(() => undefined); }, DELAI_ENREGISTREMENT_MS);
    return () => clearTimeout(t);
  }, [chemin, reponses, memoire]);

  const oublierBrouillon = useCallback(() => {
    setBrouillon(null);
    void memoire.ecrire('').catch(() => undefined);
  }, [memoire]);
  const recommencer = useCallback(() => { setReponses(REPONSES_VIDES); cache.clear(); oublierBrouillon(); garderCarteGrise(null); }, [cache, oublierBrouillon]);
  const valeur = useMemo(() => ({ reponses, modifier, recommencer, cache, brouillon, oublierBrouillon, carteGrise, garderCarteGrise }),
    [reponses, modifier, recommencer, cache, brouillon, oublierBrouillon, carteGrise]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSimulation(): Valeur {
  const c = useContext(Contexte);
  if (!c) throw new Error('useSimulation hors de FournisseurSimulation');
  return c;
}
