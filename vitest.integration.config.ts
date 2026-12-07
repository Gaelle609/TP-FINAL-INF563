// Config Vitest pour les tests d'integration contre le VRAI serveur (http://localhost:3000)
// Preconditions : docker compose up (MongoDB), npm run dev, .env.local avec MONGODB_URI
// Le test se saute proprement (ctx.skip) si le serveur est absent.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30000,
  },
});
