import * as Application from 'expo-application';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { useApi } from '../api/ContexteApi';
import { URL_API } from '../api/client';
import type { components } from '../api/schema';
import { useAppareil } from '../suivi/ContexteJournal';
import { FeuilleMiseAJour, FeuilleNouveautes } from './feuilles';
import { ABSENCE_AVANT_RECHARGEMENT_MS, appliquerMiseAJour, telechargerMiseAJour } from './miseAJourSilencieuse';
import { nouveautesDepuis, VERSION_APP, type Nouveaute } from './nouveautes';
import { memoireAppareil, type Memoire } from './stockage';

export type ConfigurationApplication = components['schemas']['ConfigurationApplication'];

/**
 * Codes des fonctionnalités pilotées depuis le back office (feature flags). Ajouter le code ici
 * avant de l'utiliser : `const actif = useFonctionnalite('declaration_sinistre')`. Une fonctionnalité
 * inconnue du serveur, ou sans réseau au premier lancement, est désactivée.
 */
export type CodeFonctionnalite = string;

const Contexte = createContext<ConfigurationApplication | null>(null);

const plateforme = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

function buildInstalle(): number | undefined {
  const b = Number(Application.nativeBuildVersion);
  return Platform.OS !== 'web' && Number.isInteger(b) && b > 0 ? b : undefined;
}

type Memoires = { configuration: Memoire; versionVue: Memoire };
const MEMOIRES: Memoires = { configuration: memoireAppareil('walloo24.configuration'), versionVue: memoireAppareil('walloo24.version-vue') };

/**
 * Configuration de l'application : feature flags, mise à jour à installer, « Quoi de neuf ».
 * Relue au lancement et au retour au premier plan ; la dernière réponse est gardée pour le
 * lancement suivant sans réseau.
 */
export function FournisseurApplication({ children, memoires = MEMOIRES }: { children: ReactNode; memoires?: Memoires }) {
  const client = useApi();
  const appareil = useAppareil();
  const [config, setConfig] = useState<ConfigurationApplication | null>(null);
  const [nouveautes, setNouveautes] = useState<Nouveaute[]>([]);
  const [conseilleeVue, setConseilleeVue] = useState(false);
  const enArrierePlanDepuis = useRef<number | null>(null);

  const charger = useCallback(async () => {
    try {
      const id = await appareil;
      const { data } = await client.GET('/application/configuration', {
        params: { query: { plateforme, version: VERSION_APP, build: buildInstalle(), appareil: id ?? undefined } },
      });
      if (!data) return;
      setConfig(data);
      await memoires.configuration.ecrire(JSON.stringify(data));
    } catch {
      // sans réseau : on garde la configuration connue
    }
  }, [client, appareil, memoires]);

  useEffect(() => {
    let actif = true;
    void (async () => {
      const connue = await memoires.configuration.lire();
      if (actif && connue) {
        try { setConfig((c) => c ?? (JSON.parse(connue) as ConfigurationApplication)); } catch { /* ignorée */ }
      }
      const vue = await memoires.versionVue.lire();
      const liste = nouveautesDepuis(vue);
      if (actif && liste.length) setNouveautes(liste);
      else await memoires.versionVue.ecrire(VERSION_APP); // premier lancement ou rien de neuf
    })();
    void charger();
    return () => { actif = false; };
  }, [charger, memoires]);

  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') {
        enArrierePlanDepuis.current ??= Date.now();
        return;
      }
      const absence = enArrierePlanDepuis.current === null ? 0 : Date.now() - enArrierePlanDepuis.current;
      enArrierePlanDepuis.current = null;
      void charger();
      void telechargerMiseAJour().then((nouvelle) => {
        if (nouvelle && absence >= ABSENCE_AVANT_RECHARGEMENT_MS) void appliquerMiseAJour();
      });
    });
    return () => abonnement.remove();
  }, [charger]);

  const fermerNouveautes = () => {
    setNouveautes([]);
    void memoires.versionVue.ecrire(VERSION_APP);
  };
  const ouvrir = (lien?: string) => { if (lien) void Linking.openURL(lienAbsolu(lien)); };

  const etat = config?.miseAJour.etat;
  return (
    <Contexte.Provider value={config}>
      {children}
      {etat === 'OBLIGATOIRE' ? (
        <FeuilleMiseAJour obligatoire surMettreAJour={() => ouvrir(config?.miseAJour.lien)} />
      ) : etat === 'CONSEILLEE' && !conseilleeVue ? (
        <FeuilleMiseAJour surMettreAJour={() => ouvrir(config?.miseAJour.lien)} surPlusTard={() => setConseilleeVue(true)} />
      ) : nouveautes.length > 0 ? (
        <FeuilleNouveautes nouveautes={nouveautes} surFermer={fermerNouveautes} />
      ) : null}
    </Contexte.Provider>
  );
}

/** « /application/telechargement/android » (dernière version Expo, via l'API) → adresse complète. */
export function lienAbsolu(lien: string, base = URL_API): string {
  return lien.startsWith('/') ? `${base.replace(/\/$/, '')}${lien}` : lien;
}

/** Feature flag : true si la fonctionnalité est activée pour ce téléphone (false par défaut). */
export function useFonctionnalite(code: CodeFonctionnalite): boolean {
  return useContext(Contexte)?.fonctionnalites[code] === true;
}
