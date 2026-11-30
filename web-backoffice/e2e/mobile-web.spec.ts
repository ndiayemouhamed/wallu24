import { expect, test } from '@playwright/test';

// Version web de l'application mobile, contre le vrai backend et les offres de démonstration.
const MOBILE = process.env.MOBILE_URL ?? 'http://127.0.0.1:8082';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('simulation Auto de l’accueil aux prix des assureurs', async ({ page }) => {
  await page.goto(MOBILE);
  await expect(page.getByText('Mes simulations')).toBeVisible();
  await page.getByTestId('simuler').click();

  await page.getByRole('button', { name: /^Auto \/ Moto/ }).click();
  await page.getByRole('button', { name: /^Particuliers \/ Tourisme/ }).click();

  await expect(page.getByRole('heading', { name: 'Votre voiture' })).toBeVisible();
  await page.getByTestId('voir-prix').click();
  await expect(page.getByText('2 réponses à corriger')).toBeVisible();
  await page.getByTestId('energie-ESSENCE').click();
  await page.getByTestId('valeur').fill('6000000');
  await page.getByTestId('voir-prix').click();

  await expect(page.getByTestId('prix-CONFORT')).toContainText(/\d F$/, { timeout: 20_000 });
  await expect(page.getByTestId('prix-ESSENTIEL')).toContainText(/\d F$/);
  await page.getByTestId('comparer').click();

  await expect(page.getByRole('heading', { name: 'Les prix des assureurs' })).toBeVisible();
  const offres = page.locator('[data-testid^="offre-"]');
  await expect(offres.first()).toBeVisible({ timeout: 20_000 });
  expect(await offres.count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByText('Moins cher')).toBeVisible();
});
