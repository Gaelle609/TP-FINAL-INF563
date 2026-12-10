import { afterEach, describe, expect, test } from 'vitest';
import { GET } from '@/app/api/test/journal/route';

const ancienModeTest = process.env.TEST_MODE;

afterEach(() => {
  if (ancienModeTest === undefined) {
    delete process.env.TEST_MODE;
  } else {
    process.env.TEST_MODE = ancienModeTest;
  }
});

describe('LOT 8 - Sécurité du journal applicatif', () => {
  test('404 lorsque le mode test est désactivé', async () => {
    process.env.TEST_MODE = '0';

    const reponse = await GET();

    expect(reponse.status).toBe(404);
  });

  test('200 lorsque le mode test est activé', async () => {
    process.env.TEST_MODE = '1';

    const reponse = await GET();
    const donnees = await reponse.json();

    expect(reponse.status).toBe(200);
    expect(Array.isArray(donnees.lignes)).toBe(true);
    expect(donnees.lignes.length).toBeLessThanOrEqual(200);
  });
});
