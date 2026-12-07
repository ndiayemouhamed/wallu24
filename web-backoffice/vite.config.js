/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// En développement, /api est relayé vers le backend local (docker compose), comme le fait
// nginx en production : le navigateur ne parle qu'à une seule origine, sans CORS.
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:8080',
                rewrite: (chemin) => chemin.replace(/^\/api/, ''),
            },
        },
    },
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./src/test-setup.ts'],
        css: false,
        exclude: ['e2e/**', 'node_modules/**'],
        // npm run test:couverture → coverage/lcov.info (pour Sonar), sans seuil pour l'instant.
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{ts,tsx}'],
            exclude: ['src/**/*.test.{ts,tsx}', 'src/test-setup.ts', 'src/api/schema.d.ts', 'src/**/*.d.ts'],
            reporter: ['text-summary', 'lcov'],
        },
    },
});
