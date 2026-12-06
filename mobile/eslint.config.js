// ESLint (npm run lint) : configuration recommandée par Expo.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'coverage/*', 'web-build/*', 'test-results/*', 'playwright-report/*', 'src/api/schema.d.ts'] },
  {
    rules: {
      // Règle pensée pour le HTML : en React Native, les apostrophes du texte français ne posent aucun problème.
      'react/no-unescaped-entities': 'off',
      // Règles du React Compiler : un écran signalé n'est simplement pas optimisé par le compilateur.
      // Signalées en avertissement, à reprendre écran par écran.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
]);
