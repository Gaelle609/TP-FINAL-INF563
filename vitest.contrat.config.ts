// Config Vitest pour les tests de contrat Pact
// Le test se saute proprement (ctx.skip) si le binaire natif Pact manque.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/contrat/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
  },
});
