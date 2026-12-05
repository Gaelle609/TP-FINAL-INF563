// Stryker sans les tests en echec sur la version defectueuse
// Les tests restent intacts : on change seulement la config de lancement.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  mutate: ['src/domain/**/*.ts'],
  reporters: ['clear-text', 'html', 'progress'],
  thresholds: { high: 85, low: 70, break: null },
  vitest: { configFile: 'vitest.coverage.config.ts' },
};
