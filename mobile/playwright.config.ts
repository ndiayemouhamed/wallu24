import { defineConfig } from '@playwright/test';

/**
 * Tests de responsivité : chaque écran de src/app est ouvert sur plusieurs tailles de téléphone
 * (version web exportée, API simulée). Lancer : npm run test:responsive
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'fr-FR',
    timezoneId: 'Africa/Dakar',
    // Chrome du poste si PLAYWRIGHT_CHROME est défini (sinon le Chromium de Playwright).
    launchOptions: process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {},
  },
  webServer: { command: 'node e2e/serveur.mjs', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
});
