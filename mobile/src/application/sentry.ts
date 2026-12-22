import * as Sentry from '@sentry/react-native';
import { Platform } from 'react-native';
import { filtrerEvenement, filtrerFilAriane } from './filtreSentry';

/**
 * Remontée des erreurs vers Sentry (docs/deploiement.md, section « Sentry »). Sans DSN, le SDK
 * n'est pas démarré : développement, tests et CI n'envoient rien.
 * - Application installée : DSN figé à la construction (variable EAS EXPO_PUBLIC_SENTRY_DSN).
 * - Version web : DSN lu au démarrage sur /sentry.json, servi par nginx (SENTRY_DSN du conteneur),
 *   car la même image sert la recette et la production.
 */
export type ConfigurationSentry = { dsn?: string; environment?: string; release?: string };

export async function lireConfigurationSentry(plateforme: string = Platform.OS): Promise<ConfigurationSentry> {
  if (plateforme !== 'web') {
    return { dsn: process.env.EXPO_PUBLIC_SENTRY_DSN, environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || 'production' };
  }
  try {
    const reponse = await fetch('/sentry.json', { cache: 'no-store' });
    if (!reponse.ok || !reponse.headers.get('content-type')?.includes('json')) return {};
    return (await reponse.json()) as ConfigurationSentry;
  } catch {
    return {};
  }
}

/** Démarre Sentry si un DSN est configuré ; true s'il est démarré. Ne lève jamais d'erreur. */
export async function demarrerSentry(plateforme: string = Platform.OS): Promise<boolean> {
  const { dsn, environment, release } = await lireConfigurationSentry(plateforme);
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: environment || undefined,
      release: release || undefined,
      sendDefaultPii: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      reportAccessibilityIdentifier: false,
      enableCaptureFailedRequests: false,
      beforeSend: filtrerEvenement,
      beforeBreadcrumb: filtrerFilAriane,
    });
    return true;
  } catch {
    return false;
  }
}
