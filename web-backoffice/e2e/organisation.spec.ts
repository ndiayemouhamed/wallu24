import { expect, test } from '@playwright/test';

const LOGIN = process.env.E2E_LOGIN ?? 'ci.admin';
const MOT_DE_PASSE = process.env.E2E_MOT_DE_PASSE ?? 'Mot-de-passe-CI-42';
// PNG 1 × 1 valide.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('connexion, opérateur avec logo, réseau, déconnexion', async ({ page }) => {
  const n = Date.now().toString().slice(-6);
  const nomOperateur = `Operateur E2E ${n}`;

  await test.step('connexion', async () => {
    await page.goto('/operateurs');
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
    await page.getByLabel('Login').fill(LOGIN);
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByText('Administrateur plateforme')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Opérateurs' })).toBeVisible();
  });

  await test.step('création d\'un opérateur', async () => {
    await page.getByRole('link', { name: 'Nouvel opérateur' }).click();
    const champ = (libelle: string, n = 0) => page.getByLabel(new RegExp(`^${libelle}`)).nth(n);
    await champ('Nom').fill(nomOperateur);
    await champ('Adresse').fill('Avenue Lamine Guèye');
    await champ('Ville').fill('Dakar');
    await champ('Téléphone').fill(`33 8${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)}`);
    await champ('E-mail').fill(`op${n}@e2e.sn`);
    await champ('Prénom').fill('Awa');
    await champ('Nom', 1).fill('Diop');
    await champ('Téléphone', 1).fill(`77 6${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)}`);
    await champ('E-mail', 1).fill(`awa${n}@e2e.sn`);
    await champ('NINEA').fill(`E2E${n}`);
    await champ('Registre du commerce').fill(`SN-E2E-${n}`);
    await page.getByRole('button', { name: "Créer l'opérateur" }).click();
    await expect(page.getByText('Opérateur créé')).toBeVisible();
    await expect(page.getByRole('heading', { name: nomOperateur })).toBeVisible();
  });

  await test.step('dépôt du logo', async () => {
    await page.getByLabel(/Déposer un logo/).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByText('Logo enregistré.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Logo actuel' })).toBeVisible();
  });

  await test.step('recherche dans la liste', async () => {
    await page.getByRole('link', { name: 'Opérateurs', exact: true }).first().click();
    await page.getByRole('searchbox', { name: 'Rechercher un opérateur' }).fill(`E2E ${n}`);
    await expect(page.getByRole('link', { name: new RegExp(nomOperateur) })).toBeVisible();
  });

  await test.step('création d\'un réseau', async () => {
    await page.goto('/reseaux/nouveau');
    await page.getByLabel(/^Opérateur/).selectOption({ label: nomOperateur });
    await page.getByLabel(/^Code/).fill(`E2E-${n}`);
    await page.getByLabel(/^Rémunération/).fill('12,5');
    await page.getByLabel(/^Nom/).fill(`Agences E2E ${n}`);
    await page.getByLabel(/^Adresse du siège/).fill('Route de Rufisque');
    await page.getByLabel(/^Ville/).fill('Pikine');
    await page.getByLabel(/^Téléphone/).fill(`33 9${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)}`);
    await page.getByLabel(/^E-mail/).fill(`res${n}@e2e.sn`);
    await page.getByRole('button', { name: 'Créer le réseau' }).click();
    await expect(page.getByText('Réseau créé')).toBeVisible();
    await page.goto(`/reseaux?q=E2E-${n}`);
    await expect(page.getByRole('row').filter({ hasText: `E2E-${n}` })).toContainText('12,50 %');
  });

  await test.step('déconnexion', async () => {
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
    await page.goto('/operateurs');
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  });
});
