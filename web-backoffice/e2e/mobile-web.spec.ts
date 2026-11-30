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
  await expect(page.getByText('4 réponses à corriger')).toBeVisible();
  await page.getByTestId('immatriculation').fill('DK-1234-AB');
  await page.getByTestId('annee').fill('2019');
  // Hybride essence : tarifé avec le barème hybride de chaque compagnie.
  await page.getByTestId('carburant-HYBRIDE').click();
  await page.getByTestId('moteur-ESSENCE').click();
  await page.getByTestId('valeur-neuve').fill('9000000');
  await page.getByTestId('valeur-declaree').fill('6000000');
  await page.getByTestId('voir-prix').click();

  await expect(page.getByTestId('prix-CONFORT')).toContainText(/\d F$/, { timeout: 20_000 });
  await expect(page.getByTestId('prix-ESSENTIEL')).toContainText(/\d F$/);
  await page.getByTestId('comparer').click();

  await expect(page.getByRole('heading', { name: 'Les prix des assureurs' })).toBeVisible();
  const offres = page.locator('[data-testid^="offre-"]');
  await expect(offres.first()).toBeVisible({ timeout: 20_000 });
  expect(await offres.count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByText('Moins cher')).toBeVisible();

  // Lot 2 : « Choisir » une offre sans compte ouvre l'inscription, puis l'écran du code.
  await page.locator('[data-testid^="offre-"]').first().getByRole('button', { name: /^Choisir/ }).click();
  await expect(page.getByRole('heading', { name: 'Nouveau compte' })).toBeVisible();
  const numero = `77${String(Date.now()).slice(-7)}`;
  await page.getByTestId('nom').fill('Diop');
  await page.getByTestId('prenom').fill('Awa');
  await page.getByTestId('telephone').fill(numero);
  await page.getByTestId('sinscrire').click();
  await expect(page.getByRole('heading', { name: 'Code reçu' })).toBeVisible();
  await expect(page.getByTestId('destination')).toContainText('+221 77');
});
