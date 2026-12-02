This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Responsivité (obligatoire)

L'application doit tenir sur tous les téléphones : Android bas de gamme (Tecno, itel, Infinix : 320–360 dp, écran court), Galaxy Z Fold fermé (344 dp) et ouvert, tablette, et avec le texte du téléphone agrandi.

- Textes : toujours `Texte` (jamais `<Text>` direct) ; chaque `TextInput` a `maxFontSizeMultiplier={ECHELLE_MAX}`.
- Un champ en `flex: 1` dans une ligne a aussi `minWidth: 0`.
- Plaques, numéros de contrat/sinistre : `Morceaux` (jamais coupés au trait d'union).
- Deux cases côte à côte : `Deux` (elles passent l'une sous l'autre quand la place manque). Écrans étroits : `useEtroit()`.
- Pas de largeur fixe au-delà de 280 dp ; l'application est centrée à `LARGEUR_MAX` sur grand écran.
- **Tout nouvel écran de `src/app` s'ajoute à `ECRANS` dans `e2e/responsive.spec.ts`** (sinon le test « couverture » échoue), avec ses réponses d'API dans `e2e/donnees.ts`.
- Avant de livrer : `npm test` (garde-fous dans le code) et `npm run test:responsive` (chaque écran × 10 tailles ; captures dans `test-results/`). En local sans Chromium de Playwright : `PLAYWRIGHT_CHROME=/chemin/vers/chrome npm run test:responsive`.
