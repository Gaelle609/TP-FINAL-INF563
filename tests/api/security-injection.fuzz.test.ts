import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser } from '../helpers/api';

beforeEach(reinitialiser);

describe('LOT 8 - Sécurité : injections et entrées malformées', () => {
  const telephoneValide = '+237677009999';
  const motDePasseValide = 'motdepasse-1';

  test.each([
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    '<svg onload=alert(1)>',
    "'; DROP TABLE utilisateurs; --",
    '123456',
    'A'.repeat(51),
    '',
  ])('rejette un nom suspect ou invalide : %s', async (nom) => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: {
        nom,
        telephone: telephoneValide,
        motDePasse: motDePasseValide,
      },
    });

    expect(r.statut).toBe(400);
  });

  test.each([
    null,
    123456,
    {},
    [],
  ])('rejette un nom dont le type est incorrect : %s', async (nom) => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: {
        nom,
        telephone: telephoneValide,
        motDePasse: motDePasseValide,
      },
    });

    expect(r.statut).toBe(400);
  });

  test.each([
    null,
    123456,
    {},
    [],
    'telephone-invalide',
    '+23767700999<script>',
    '+237000000000',
  ])('rejette un téléphone malformé : %s', async (telephone) => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: {
        nom: 'Paul Ngo',
        telephone,
        motDePasse: motDePasseValide,
      },
    });

    expect(r.statut).toBe(400);
  });

  test.each([
    null,
    123456,
    {},
    [],
    'court',
  ])('rejette un mot de passe invalide : %s', async (motDePasse) => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: {
        nom: 'Paul Ngo',
        telephone: telephoneValide,
        motDePasse,
      },
    });

    expect(r.statut).toBe(400);
  });

  test('ne provoque pas une erreur serveur avec une série de noms malformés', async () => {
    const entrees = [
      '<script>',
      '<iframe src=x>',
      '{{constructor}}',
      '${process.env}',
      ' OR 1=1 --',
      'A'.repeat(1000),
      '😀😀😀',
      '\u0000\u0001',
    ];

    for (const nom of entrees) {
      const r = await api('POST', '/api/auth/inscription', {
        corps: {
          nom,
          telephone: telephoneValide,
          motDePasse: motDePasseValide,
        },
      });

      expect(r.statut).not.toBe(500);
      expect(r.statut).toBe(400);
    }
  });
});
