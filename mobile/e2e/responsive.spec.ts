import { expect, test, type Page } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CARTE_GRISE_LUE, JETONS, MOTO, ROUTES, VOITURE } from './donnees';

/**
 * Responsivité : chaque écran de src/app, sur chaque taille de téléphone, ne doit avoir
 * ni mot coupé au milieu, ni texte rogné par son cadre, ni élément hors de l'écran.
 *
 * Ajouter un écran dans src/app sans l'ajouter à ECRANS fait échouer le test « couverture ».
 */

type Appareil = { nom: string; largeur: number; hauteur: number; texte?: number };
const APPAREILS: Appareil[] = [
  { nom: 'très petit Android (320×568)', largeur: 320, hauteur: 568 },
  { nom: 'Tecno / itel bas de gamme (360×640)', largeur: 360, hauteur: 640 },
  { nom: 'Tecno Spark / Infinix (360×800)', largeur: 360, hauteur: 800 },
  { nom: 'Galaxy Z Fold fermé (344×882)', largeur: 344, hauteur: 882 },
  { nom: 'téléphone courant (393×852)', largeur: 393, hauteur: 852 },
  { nom: 'grand Android (412×915)', largeur: 412, hauteur: 915 },
  { nom: 'Galaxy Z Fold ouvert (673×841)', largeur: 673, hauteur: 841 },
  { nom: 'tablette (800×1280)', largeur: 800, hauteur: 1280 },
  // Texte du téléphone agrandi au maximum accepté par l'application (ECHELLE_MAX = 1,2).
  { nom: 'Fold fermé, grand texte', largeur: 344, hauteur: 882, texte: 1.2 },
  { nom: 'Tecno bas de gamme, grand texte', largeur: 360, hauteur: 640, texte: 1.2 },
];

type Ecran = {
  /** Fichier de src/app (sans .tsx). */
  fichier: string;
  /** Adresse ouverte (plusieurs variantes possibles). */
  url: string;
  nom?: string;
  connecte?: boolean;
  /** Réponses de simulation propres à l'écran (par défaut VOITURE). */
  voiture?: Record<string, unknown>;
  simulation?: boolean;
  /** Simulation interrompue gardée sur le téléphone (carte « Reprendre ma simulation »). */
  brouillon?: boolean;
  /** Gestes avant le contrôle (ex. passer à l'étape 2). */
  preparer?: (page: Page) => Promise<void>;
  /** Réseau coupé : aucun appel à l'API n'aboutit (bandeau « Pas de connexion internet »). */
  horsLigne?: boolean;
  /** Carte grise déjà lue (écran « Vérifiez votre voiture »). */
  carteGrise?: Record<string, unknown>;
};

const appuyer = (page: Page, id: string) => page.getByTestId(id).click();
/** Photo du devant choisie (version web : choix d'un fichier), pour voir l'étape « dos ». */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const devantPris = async (page: Page) => {
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), appuyer(page, 'photo-recto')]);
  await choix.setFiles({ name: 'recto.png', mimeType: 'image/png', buffer: PNG });
  await page.getByTestId('photo-verso').waitFor();
};
const etape1Sinistre = async (page: Page) => {
  await appuyer(page, 'type-ACCIDENT');
  await page.getByTestId('champ-heure').fill('18:30');
  await page.getByTestId('champ-lieu').fill('Rond-point Sahm, Dakar');
  await appuyer(page, 'suivant');
};

const ECRANS: Ecran[] = [
  { fichier: 'index', url: '/', nom: 'accueil (visiteur)' },
  { fichier: 'index', url: '/', nom: 'accueil (client)', connecte: true },
  { fichier: 'index', url: '/', nom: 'accueil (visiteur, simulation à reprendre)', brouillon: true },
  { fichier: 'index', url: '/', nom: 'accueil (client, simulation à reprendre)', connecte: true, brouillon: true },
  { fichier: 'bientot', url: '/bientot?titre=Assurance%20habitation%20et%20multirisque' },
  { fichier: 'compte/inscription', url: '/compte/inscription' },
  { fichier: 'compte/code', url: '/compte/code?id=insc-1&canal=SMS&destination=%2B221774120815&renvoi=30' },
  { fichier: 'compte/code-secret', url: '/compte/code-secret?id=insc-1' },
  { fichier: 'compte/connexion', url: '/compte/connexion' },
  { fichier: 'compte/index', url: '/compte', nom: 'paramètres', connecte: true },
  { fichier: 'compte/parrainage', url: '/compte/parrainage', connecte: true },
  { fichier: 'compte/code-promo', url: '/compte/code-promo', connecte: true },
  { fichier: 'compte/service-client', url: '/compte/service-client', connecte: true },
  { fichier: 'compte/faq', url: '/compte/faq', connecte: true },
  { fichier: 'compte/modifier-code', url: '/compte/modifier-code', connecte: true },
  { fichier: 'compte/appareils', url: '/compte/appareils', connecte: true },
  { fichier: 'compte/biometrie', url: '/compte/biometrie', connecte: true },
  { fichier: 'compte/conditions', url: '/compte/conditions', connecte: true },
  { fichier: 'compte/confidentialite', url: '/compte/confidentialite', connecte: true },
  { fichier: 'compte/deconnexion', url: '/compte/deconnexion', connecte: true },
  { fichier: 'compte/supprimer', url: '/compte/supprimer', connecte: true },
  { fichier: 'compte/supprimer', url: '/compte/supprimer', nom: 'supprimer (code secret)', connecte: true, preparer: async (p) => { await appuyer(p, 'case-compris'); await appuyer(p, 'supprimer'); } },
  { fichier: 'simulation/branche', url: '/simulation/branche' },
  { fichier: 'simulation/categorie', url: '/simulation/categorie', simulation: true },
  { fichier: 'simulation/carte-grise', url: '/simulation/carte-grise', simulation: true },
  { fichier: 'simulation/carte-grise', url: '/simulation/carte-grise', nom: 'carte grise (moto)', simulation: true, voiture: MOTO },
  { fichier: 'simulation/carte-grise', url: '/simulation/carte-grise', nom: 'carte grise, le dos', simulation: true, preparer: devantPris },
  { fichier: 'simulation/vehicule', url: '/simulation/vehicule', simulation: true },
  { fichier: 'simulation/vehicule', url: '/simulation/vehicule', nom: 'vérifiez votre voiture (carte grise lue)', simulation: true, carteGrise: CARTE_GRISE_LUE },
  { fichier: 'simulation/valeur', url: '/simulation/valeur', simulation: true },
  { fichier: 'simulation/formules', url: '/simulation/formules', simulation: true },
  { fichier: 'simulation/offres', url: '/simulation/offres', simulation: true },
  { fichier: 'simulation/garanties', url: '/simulation/garanties', simulation: true },
  { fichier: 'simulation/aucune-offre', url: '/simulation/aucune-offre', simulation: true },
  { fichier: 'simulation/vehicule', url: '/simulation/vehicule', nom: 'moto', simulation: true, voiture: MOTO },
  { fichier: 'simulation/formules', url: '/simulation/formules', nom: 'formules moto', simulation: true, voiture: MOTO },
  { fichier: 'simulation/garanties', url: '/simulation/garanties', nom: 'garanties moto', simulation: true, voiture: MOTO },
  { fichier: 'simulations', url: '/simulations', connecte: true },
  // Sans plaque : avec une plaque valide, l'écran demande le devis tout de suite et n'affiche pas le formulaire.
  { fichier: 'souscription/nouveau', url: '/souscription/nouveau?compagnie=AXA', connecte: true, simulation: true, voiture: { ...VOITURE, immatriculation: '' } },
  { fichier: 'souscription/devis/[id]', url: '/souscription/devis/devis-1', connecte: true },
  { fichier: 'souscription/devis/[id]', url: '/souscription/devis/devis-moto', nom: 'devis moto', connecte: true },
  { fichier: 'souscription/pieces/[id]', url: '/souscription/pieces/devis-1', connecte: true },
  { fichier: 'souscription/paiement/[id]', url: '/souscription/paiement/devis-1', connecte: true },
  { fichier: 'souscription/attente/[id]', url: '/souscription/attente/paie-1', connecte: true },
  { fichier: 'souscription/attente/[id]', url: '/souscription/attente/paie-2', nom: 'attente (aide après 2 min)', connecte: true },
  { fichier: 'contrats/index', url: '/contrats', connecte: true },
  { fichier: 'contrats/[id]/index', url: '/contrats/contrat-1', connecte: true },
  { fichier: 'contrats/[id]/attestation', url: '/contrats/contrat-1/attestation', connecte: true },
  { fichier: 'objets/index', url: '/objets', connecte: true },
  { fichier: 'objets/[id]', url: '/objets/objet-1', connecte: true },
  { fichier: 'objets/ajout', url: '/objets/ajout', connecte: true },
  { fichier: 'sinistres/index', url: '/sinistres', connecte: true },
  { fichier: 'sinistres/declarer', url: '/sinistres/declarer?contrat=contrat-1', nom: 'déclarer (étape 1)', connecte: true },
  { fichier: 'sinistres/declarer', url: '/sinistres/declarer?contrat=contrat-1', nom: 'déclarer (étape 1, erreurs)', connecte: true, preparer: (p) => appuyer(p, 'suivant') },
  { fichier: 'sinistres/declarer', url: '/sinistres/declarer?contrat=contrat-1', nom: 'déclarer (étape 2, erreurs)', connecte: true, preparer: async (p) => { await etape1Sinistre(p); await appuyer(p, 'suivant'); } },
  { fichier: 'sinistres/envoye', url: '/sinistres/envoye?numero=SIN-2026-000027&compagnie=AXA&nom=AXA%20S%C3%A9n%C3%A9gal' },
  { fichier: 'index', url: '/', nom: 'accueil (visiteur, hors ligne)', horsLigne: true },
];

test('couverture : chaque écran de src/app est contrôlé', () => {
  const app = join(__dirname, '..', 'src', 'app');
  const lister = (d: string): string[] => readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? lister(join(d, e.name)) : e.name.endsWith('.tsx') && !e.name.startsWith('_') ? [join(d, e.name)] : []));
  const fichiers = lister(app).map((f) => relative(app, f).replace(/\\/g, '/').replace(/\.tsx$/, ''));
  const couverts = new Set(ECRANS.map((e) => e.fichier));
  expect(fichiers.filter((f) => !couverts.has(f)), 'écrans à ajouter dans e2e/responsive.spec.ts').toEqual([]);
});

/** Faux backend, session et réponses de simulation, posés avant le chargement. */
async function preparer(page: Page, ecran: Ecran, inconnues: string[]) {
  await page.route('**/api/**', async (route) => {
    if (ecran.horsLigne) return route.abort('internetdisconnected');
    const req = route.request();
    const chemin = new URL(req.url()).pathname.replace(/^\/api/, '');
    const r = ROUTES[`${req.method()} ${chemin}`];
    if (!r) {
      inconnues.push(`${req.method()} ${chemin}`);
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 404, code: 'RESSOURCE_INTROUVABLE' }) });
    }
    const corps = (() => { try { return req.postDataJSON(); } catch { return undefined; } })();
    const { status = 200, corps: reponse } = r(corps);
    return route.fulfill({ status, contentType: 'application/json', body: reponse === null ? '' : JSON.stringify(reponse) });
  });
  await page.addInitScript(({ connecte, simulation, voiture, refresh, brouillon, carteGrise }) => {
    if (connecte) localStorage.setItem('walloo24.refresh', refresh); else localStorage.removeItem('walloo24.refresh');
    if (simulation) (globalThis as Record<string, unknown>).__WALLOO24_REPONSES__ = voiture;
    if (carteGrise) (globalThis as Record<string, unknown>).__WALLOO24_CARTE_GRISE__ = carteGrise;
    if (brouillon) localStorage.setItem('walloo24.simulation.brouillon', JSON.stringify({ reponses: voiture, etape: '/simulation/formules', enregistreLe: new Date().toISOString() }));
    else localStorage.removeItem('walloo24.simulation.brouillon');
  }, { connecte: !!ecran.connecte, simulation: !!ecran.simulation, voiture: ecran.voiture ?? VOITURE, refresh: JETONS.refreshToken, brouillon: !!ecran.brouillon, carteGrise: ecran.carteGrise ?? null });
}

/**
 * Simule le réglage « taille du texte » du téléphone (fontScale Android) : la taille et l'interligne
 * des textes et des champs sont multipliés, pas les icônes ni les cadres.
 */
function agrandirTexte(k: number) {
  for (const el of document.querySelectorAll<HTMLElement>('[dir="auto"], input, textarea')) {
    if (el.dataset.agrandi) continue;
    const st = getComputedStyle(el);
    const taille = parseFloat(st.fontSize);
    const interligne = st.lineHeight === 'normal' ? null : parseFloat(st.lineHeight);
    el.style.fontSize = `${taille * k}px`;
    if (interligne) el.style.lineHeight = `${interligne * k}px`;
    el.dataset.agrandi = '1';
  }
}

type Bilan = { problemes: string[]; avertissements: string[] };

/** Contrôles faits dans la page (DOM de react-native-web). */
function controler(): Bilan {
  const problemes = new Set<string>();
  const avertissements = new Set<string>();
  const L = window.innerWidth;
  const H = window.innerHeight;
  const court = (t: string) => (t.length > 40 ? `${t.slice(0, 40)}…` : t).trim();
  const tronque = (e: Element) => {
    const st = getComputedStyle(e);
    return st.textOverflow === 'ellipsis' || st.webkitLineClamp !== 'none';
  };

  /** Vérifie qu'un rectangle tient dans ses cadres (conteneurs qui rognent) et dans l'écran. */
  function cadrer(depart: Element, r: DOMRect, quoi: string, depuisLuiMeme = false) {
    let defileX = false;
    let defileY = false;
    for (let a = depuisLuiMeme ? depart : depart.parentElement; a && a !== document.body; a = a.parentElement) {
      const st = getComputedStyle(a);
      const b = a.getBoundingClientRect();
      const rogneX = st.overflowX === 'hidden' || st.overflowX === 'clip';
      const rogneY = st.overflowY === 'hidden' || st.overflowY === 'clip';
      if (/(auto|scroll)/.test(st.overflowX)) defileX = true;
      if (/(auto|scroll)/.test(st.overflowY)) defileY = true;
      if (!defileX && rogneX && (r.right > b.right + 1 || r.left < b.left - 1)) {
        (tronque(a) ? avertissements : problemes).add(`${quoi} rogné à droite/gauche par son cadre`);
        return;
      }
      if (!defileY && rogneY && (r.bottom > b.bottom + 1 || r.top < b.top - 1) && b.height > 0) {
        (tronque(a) ? avertissements : problemes).add(`${quoi} rogné en bas par son cadre`);
        return;
      }
    }
    if (!defileX && (r.right > L + 1 || r.left < -1)) problemes.add(`${quoi} sort de l'écran sur le côté`);
    if (!defileY && r.bottom > H + 1) problemes.add(`${quoi} sort de l'écran en bas (sans défilement)`);
  }

  // 1. Textes : mot coupé au milieu, texte rogné, texte hors écran.
  const marcheur = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = marcheur.nextNode() as Text | null; n; n = marcheur.nextNode() as Text | null) {
    const el = n.parentElement;
    if (!el || !n.data.trim() || !el.checkVisibility({ opacityProperty: false, visibilityProperty: true })) continue;
    if (el.closest('svg, script, style, [aria-hidden="true"]')) continue;
    for (const m of n.data.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const lignes = [...range.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top));
      // « déclarez-le », « Rond-point » peuvent passer à la ligne après le trait d'union ; pas une plaque ni un numéro.
      const composeFrancais = /^[\p{L}'’]+(-[\p{L}'’]+)+[.,;:!?»)]*$/u.test(m[0]);
      if (!composeFrancais && lignes.some((t) => Math.abs(t - lignes[0]) > 3)) problemes.add(`mot coupé : « ${m[0]} »`);
    }
    const tout = document.createRange();
    tout.selectNodeContents(n);
    const r = tout.getBoundingClientRect();
    if (r.width > 0) cadrer(el, r, `texte « ${court(n.data)} »`, true);
  }

  // 2. Champs et boutons : dans l'écran, pas rognés ; indication (placeholder) lisible ; cible tactile.
  for (const el of document.querySelectorAll('input, textarea, [role="button"]')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    const nom = el.getAttribute('aria-label') ?? (el as HTMLElement).innerText?.trim() ?? el.tagName;
    cadrer(el, r, el.matches('[role="button"]') ? `bouton « ${court(nom)} »` : `champ « ${court(nom)} »`);
    if (el.matches('[role="button"]') && (r.width < 40 || r.height < 40)) avertissements.add(`petite cible tactile « ${court(nom)} » (${Math.round(r.width)}×${Math.round(r.height)})`);
    if (el instanceof HTMLInputElement && !el.value && el.placeholder && el.scrollWidth > el.clientWidth + 1) avertissements.add(`indication tronquée « ${court(el.placeholder)} »`);
    if (el instanceof HTMLInputElement && el.value && el.scrollWidth > el.clientWidth + 1) problemes.add(`valeur rognée dans le champ « ${court(nom)} » : « ${el.value} »`);
  }

  // 3. Pas de défilement horizontal de la page.
  if (document.documentElement.scrollWidth > L + 1) problemes.add(`la page déborde en largeur (${document.documentElement.scrollWidth} px pour ${L})`);

  return { problemes: [...problemes], avertissements: [...avertissements] };
}

for (const appareil of APPAREILS) {
  test.describe(appareil.nom, () => {
    test.use({ viewport: { width: appareil.largeur, height: appareil.hauteur }, hasTouch: true, isMobile: false });
    for (const ecran of ECRANS) {
      test(ecran.nom ?? ecran.fichier, async ({ page }, info) => {
        const inconnues: string[] = [];
        const plantages: string[] = [];
        page.on('pageerror', (e) => plantages.push(e.message));
        await preparer(page, ecran, inconnues);
        await page.goto(ecran.url);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        if (ecran.preparer) {
          await ecran.preparer(page);
          await page.waitForLoadState('networkidle');
        }
        await page.waitForTimeout(400); // animations d'entrée
        if (appareil.texte) {
          await page.evaluate(agrandirTexte, appareil.texte);
          await page.waitForTimeout(100);
        }
        const bilan = await page.evaluate(controler);
        const capture = info.outputPath('capture.png');
        await page.screenshot({ path: capture });
        await info.attach('capture', { path: capture, contentType: 'image/png' });
        for (const a of bilan.avertissements) info.annotations.push({ type: 'avertissement', description: a });
        expect(plantages, "erreurs JavaScript dans l'écran").toEqual([]);
        expect(inconnues, 'appels API sans réponse simulée (e2e/donnees.ts)').toEqual([]);
        const texte = (await page.locator('body').innerText()).trim();
        expect(texte.length, 'écran vide').toBeGreaterThan(20);
        if (ecran.horsLigne) await expect(page.getByTestId('bandeau-reseau')).toContainText('Pas de connexion internet');
        else expect(texte, "écran de panne au lieu de l'écran testé (données simulées à compléter ?)").not.toMatch(/Un problème de notre côté|Pas de connexion internet/);
        expect(bilan.problemes, `${ecran.nom ?? ecran.fichier} sur ${appareil.nom}`).toEqual([]);
      });
    }
  });
}
