import { defineConfig, devices } from '@playwright/test';

/**
 * Parcours de bout en bout sur la pile docker compose (backend + back office derrière nginx).
 * Lancé par la CI : BASE_URL=http://127.0.0.1:8081, E2E_LOGIN et E2E_MOT_DE_PASSE de l'administrateur initial.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:8081',
    locale: 'fr-FR',
    timezoneId: 'Africa/Dakar',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
