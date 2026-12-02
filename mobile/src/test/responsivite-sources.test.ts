import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Garde-fous de responsivité vérifiés dans le code (rapides, sans navigateur).
 * La mise en page réelle de chaque écran est contrôlée par e2e/responsive.spec.ts.
 */
const racine = join(__dirname, '..');
const fichiers = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'test' ? [] : fichiers(join(d, e.name))) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []);
const sources = fichiers(racine).map((f) => ({ nom: relative(racine, f), code: readFileSync(f, 'utf8') }));

it("n'utilise pas <Text> de react-native en direct (passer par Texte, qui limite le grand texte)", () => {
  const fautifs = sources.filter((s) => s.nom !== join('ui', 'composants.tsx') && /<Text[\s>]/.test(s.code)).map((s) => s.nom);
  expect(fautifs).toEqual([]);
});

it('limite le grand texte dans chaque champ de saisie', () => {
  const fautifs = sources.flatMap((s) => [...s.code.matchAll(/<TextInput\b[\s\S]*?\/>/g)]
    .filter((m) => !m[0].includes('maxFontSizeMultiplier'))
    .map((m) => `${s.nom} : ${m[0].slice(0, 60)}`));
  expect(fautifs).toEqual([]);
});

it('laisse les champs se rétrécir dans une ligne (flex: 1 → minWidth: 0)', () => {
  // Un TextInput en « flex: 1 » sans minWidth garde une largeur minimale et déborde de sa case sur les petits écrans.
  const fautifs = sources.flatMap((s) => [...s.code.matchAll(/^\s+(\w+): \{ flex: 1,(?![^}]*minWidth)[^}]*\}/gm)]
    .filter((m) => new RegExp(`<TextInput\\b(?:(?!\\/>)[\\s\\S])*style=\\{(s|stylesSaisie)\\.${m[1]}\\}`).test(s.code))
    .map((m) => `${s.nom} : ${m[1]}`));
  expect(fautifs).toEqual([]);
});

it('ne fixe pas de largeur en dur au-delà du plus petit écran visé (320 dp)', () => {
  const fautifs = sources.flatMap((s) => [...s.code.matchAll(/\b(?:width|minWidth): (\d{3,})/g)]
    .filter((m) => Number(m[1]) > 280)
    .map((m) => `${s.nom} : ${m[0]}`));
  expect(fautifs).toEqual([]);
});
