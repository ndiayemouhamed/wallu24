import { act, cleanup, configure } from '@testing-library/react-native';

// Après le premier rendu du routeur, react-native-screens marque les écrans comme masqués pour
// l'accessibilité dans l'environnement de test : on cherche donc aussi dans les éléments masqués.
configure({ defaultIncludeHiddenElements: true });

// renderRouter active des minuteries simulées : on vide l'arbre et les minuteries entre deux tests.
afterEach(async () => {
  await act(async () => { jest.runOnlyPendingTimers(); });
  await cleanup();
  jest.useRealTimers();
});
