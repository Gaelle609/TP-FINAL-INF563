// Config Vitest pour couverture et mutation : exclut les tests qui echouent sur la version defectueuse
// Les tests restent intacts dans leurs fichiers, on les ignore ici seulement.
import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Pattern qui exclut tous les tests en echec sur la version defectueuse :
//   ANO-*          : tests prefixes anomalie (defauts documentes)
//   attente=180+   : defaut minutesAttente (EF-TAR-04)
//   a=180,181...   : tests unitaires minutesAttente (meme defaut)
//   H-3,H-5,H-7,H-9 : defaut fuseau horaire (ENF-HOR-01)
//   estNuit 22h/06h: defaut heureLocale (meme defaut)
//   N-1,N-3 a N-6  : cascade du defaut fuseau sur nuit
//   ELI-3,ELI-L2   : defaut estEligible (EF-ATT-01)
//   MC/DC T3,T4    : meme defaut estEligible
const EXCLURE = [
  'ANO-',
  'attente=180 ', 'attente=181 ', 'attente=240 ', 'attente=241 ',
  'attente=300 ', 'attente=301 ', 'attente=1000000 ',
  'a=180 s', 'a=181 s', 'a=240 s', 'a=241 s',
  'H-3 ', 'H-5 ', 'H-7 ', 'H-9 ',
  '22h00 Douala -> nuit', '06h00 Douala -> jour',
  'N-1 ', 'N-3 ', 'N-4 ', 'N-5 ', 'N-6 ',
  'ELI-3 ', 'ELI-L2 ',
  'MC/DC T3', 'MC/DC T4',
].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

const PATTERN = `^(?!.*(${EXCLURE})).*$`;

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/api/**/*.test.ts'],
    environment: 'node',
    env: { TEST_MODE: '1', TZ: 'UTC', PASSERELLE_TIMEOUT_MS: '200', JWT_SECRET: 'secret-de-test-tres-long-0123456789abcdef' },
    testNamePattern: PATTERN,
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/services/**'],
      reporter: ['text', 'html'],
      thresholds: {
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
  },
});
