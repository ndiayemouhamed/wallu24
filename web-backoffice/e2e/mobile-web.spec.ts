import { expect, test } from '@playwright/test';

// Version web de l'application mobile, contre le vrai backend et les offres de démonstration.
const MOBILE = process.env.MOBILE_URL ?? 'http://127.0.0.1:8082';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('simulation Auto de l’accueil aux prix des assureurs', async ({ page }) => {
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[navigateur] ${m.text()}`); });
  page.on('pageerror', (e) => console.log(`[navigateur] ${e.message}`));
  await page.goto(MOBILE);
  // Accueil sans compte : la simulation est mise en avant, pas d'espace client.
  await expect(page.getByText('Que voulez-vous assurer ?')).toBeVisible();
  await expect(page.getByText('Mes simulations')).toHaveCount(0);
  await page.getByTestId('simuler').click();

  await page.getByRole('button', { name: /^Auto \/ Moto/ }).click();
  await page.getByRole('button', { name: /^Automobile\./ }).click();
  // Carte grise d'abord (lecture automatique) : ici, saisie à la main.
  await expect(page.getByRole('heading', { name: 'Le devant' })).toBeVisible();
  await page.getByTestId('saisir-main').click();

  await expect(page.getByRole('heading', { name: 'Votre voiture' })).toBeVisible();
  await page.getByTestId('voir-prix').click();
  await expect(page.getByText('2 réponses à corriger')).toBeVisible();
  // Plaque unique au format « DK 123 AB » : un essai relancé ne bute pas sur « véhicule déjà assuré ».
  const lettres = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const serie = Array.from({ length: 2 }, () => lettres[Math.floor(Math.random() * lettres.length)]).join('');
  await page.getByTestId('immatriculation').fill(`DK ${String(Date.now()).slice(-3)} ${serie}`);
  await page.getByTestId('annee').fill('2019');
  // Hybride essence : tarifé avec le barème hybride de chaque compagnie.
  await page.getByTestId('carburant-HYBRIDE').click();
  await page.getByTestId('moteur-ESSENCE').click();
  await page.getByTestId('voir-prix').click();

  await expect(page.getByTestId('prix-CONFORT')).toContainText(/\d F$/, { timeout: 20_000 });
  await expect(page.getByTestId('prix-ESSENTIEL')).toContainText(/\d F$/);
  await page.getByTestId('comparer').click();
  // Confort (vol) : la valeur de la voiture est demandée avant les offres.
  await expect(page.getByRole('heading', { name: 'Valeur de la voiture' })).toBeVisible();
  await page.getByTestId('valeur-neuve').fill('9000000');
  await page.getByTestId('valeur-declaree').fill('6000000');
  await page.getByTestId('voir-offres').click();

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

  // Mode démonstration (CI) : le code est affiché ; code secret tapé deux fois ; retour aux offres, connecté.
  await page.getByTestId('remplir-demo').click();
  await expect(page.getByTestId('titre-code-secret')).toHaveText('Choisissez votre code secret');
  for (const fois of [1, 2]) {
    for (const c of '482915') await page.getByTestId(`touche-${c}`).click();
    if (fois === 1) await expect(page.getByTestId('titre-code-secret')).toHaveText('Retapez votre code secret');
  }
  await expect(page.getByRole('heading', { name: 'Les prix des assureurs' })).toBeVisible();
  await page.locator('[data-testid^="offre-"]').first().getByRole('button', { name: /^Choisir/ }).click();

  // Devis (plaque déjà saisie), pièces, paiement Wave simulé, contrat actif et attestation.
  await expect(page.getByText("Offre d'assurance")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('total-a-payer')).toContainText(/\d F$/);
  await page.getByTestId('payer').click();
  await expect(page.getByRole('heading', { name: 'Photos des papiers' })).toBeVisible();
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
  for (const type of ['CARTE_GRISE_RECTO', 'CARTE_GRISE_VERSO', 'PIECE_IDENTITE_RECTO', 'PIECE_IDENTITE_VERSO']) {
    const choix = page.waitForEvent('filechooser');
    await page.getByTestId(`photo-${type}`).click();
    const envoi = page.waitForResponse((r) => r.url().includes(`/pieces/${type}`), { timeout: 10_000 });
    await (await choix).setFiles({ name: `${type}.jpg`, mimeType: 'image/jpeg', buffer: jpeg });
    const reponse = await envoi;
    expect(reponse.status(), await reponse.text()).toBe(204);
    await expect(page.getByTestId(`piece-${type}`)).toContainText('Ajoutée');
  }
  await page.getByTestId('continuer').click();
  await page.getByTestId('moyen-WAVE').click();
  await expect(page.getByTestId('numero-paiement')).toHaveValue(/^77 /);
  await page.getByTestId('confirmer-paiement').click();
  await expect(page.getByText('Validez dans Wave')).toBeVisible();
  await page.getByTestId('simuler-accepter').click();
  await expect(page.getByRole('heading', { name: 'Vous êtes assuré' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('numero-attestation')).toContainText(/W24-AUTO-\d{4}-\d{6}/);
  await expect(page.getByText(/Paiement Wave reçu/)).toBeVisible();
  const pdf = page.waitForResponse((r) => r.url().includes('/attestation'));
  await page.getByTestId('telecharger').click();
  const reponse = await pdf;
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()['content-type']).toBe('application/pdf');

  // Fin du parcours : retour à l'accueil (version client), puis le contrat dans « Mes contrats ».
  await page.getByTestId('retour-accueil').click();
  // Accueil client : le contrat en cours et les accès rapides.
  await expect(page.getByText('Bonjour,')).toBeVisible();
  await expect(page.getByTestId('contrat-en-cours')).toBeVisible();
  await page.getByRole('button', { name: /^Mes contrats/ }).click();
  await expect(page.getByText('En cours · 1')).toBeVisible();
  await page.getByRole('button', { name: 'Fermer', exact: true }).click();
  await page.getByRole('button', { name: /^Mes simulations/ }).click();
  await expect(page.getByText('Payé · contrat actif')).toBeVisible();
});
