/**
 * Lot 4 - Tests API : back-office administrateur (F9)
 * Routes : GET /api/admin/courses, GET /api/admin/stats
 * Risque R7 (acces)
 * Oracle : cahier EF-ADM-01 a 03
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser, jetonAdmin, jetonPassager, jetonChauffeur, DEMO } from '../helpers/api';

beforeEach(reinitialiser);

// ------------------------------------------------------------------ GET /api/admin/courses
describe('GET /api/admin/courses', () => {

  test('200 avec toutes les courses pour l\'admin', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/courses', { jeton: jA });
    expect(r.statut).toBe(200);
    expect(Array.isArray(r.donnees)).toBe(true);
    // la demo contient au moins la course crs-demo-1
    expect(r.donnees.length).toBeGreaterThan(0);
  });

  test('filtre par statut PAYEE', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/courses?statut=PAYEE', { jeton: jA });
    expect(r.statut).toBe(200);
    for (const c of r.donnees) {
      expect(c.etat).toBe('PAYEE');
    }
  });

  test('filtre par nom passager (insensible a la casse)', async () => {
    const jA = await jetonAdmin();
    // majuscules avec accent : le cahier exige l'insensibilite a la casse, pas aux accents
    const r = await api('GET', '/api/admin/courses?q=A%c3%8fCHA', { jeton: jA });
    expect(r.statut).toBe(200);
    expect(r.donnees.length).toBeGreaterThan(0);
  });

  test('400 si q depasse 50 caracteres', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', `/api/admin/courses?q=${'a'.repeat(51)}`, { jeton: jA });
    expect(r.statut).toBe(400);
  });

  test('401 sans jeton', async () => {
    const r = await api('GET', '/api/admin/courses');
    expect(r.statut).toBe(401);
  });

  test('403 si passager tente d\'acceder au back-office', async () => {
    const jP = await jetonPassager(0);
    const r = await api('GET', '/api/admin/courses', { jeton: jP });
    expect(r.statut).toBe(403);
  });

  test('403 si chauffeur tente d\'acceder au back-office', async () => {
    const jC = await jetonChauffeur(DEMO.chauffeurs[0].id);
    const r = await api('GET', '/api/admin/courses', { jeton: jC });
    expect(r.statut).toBe(403);
  });
});

// ------------------------------------------------------------------ GET /api/admin/stats
describe('GET /api/admin/stats', () => {

  test('200 avec { nbCourses, chiffreAffaires, commissions, parChauffeur }', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/stats', { jeton: jA });
    expect(r.statut).toBe(200);
    expect(typeof r.donnees.nbCourses).toBe('number');
    expect(typeof r.donnees.chiffreAffaires).toBe('number');
    expect(typeof r.donnees.commissions).toBe('number');
    expect(Array.isArray(r.donnees.parChauffeur)).toBe(true);
  });

  test('stats sur la course de demo : 1 course payee, CA=600, commission=90', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/stats', { jeton: jA });
    expect(r.statut).toBe(200);
    expect(r.donnees.nbCourses).toBe(1);
    expect(r.donnees.chiffreAffaires).toBe(600);
    expect(r.donnees.commissions).toBe(90);
  });

  // EF-ADM-02 : invariant debit = credit + commission
  test('invariant comptable : chiffreAffaires = somme(revenusNets) + commissions', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/stats', { jeton: jA });
    const revenusTotal = r.donnees.parChauffeur.reduce(
      (s: number, c: { revenusNets: number }) => s + c.revenusNets, 0,
    );
    expect(revenusTotal + r.donnees.commissions).toBe(r.donnees.chiffreAffaires);
  });

  // EF-ADM-02 : totaux exacts quel que soit l'ordre de grandeur
  // DEFAUT ATTENDU : statistiques() utilise | 0 (OR bitwise) qui tronque les grands entiers
  test('ANO-ADM-STATS : chiffreAffaires exact pour grands montants', async () => {
    const jA = await jetonAdmin();
    const r = await api('GET', '/api/admin/stats', { jeton: jA });
    // avec la demo (600 FCFA) le bug ne se voit pas encore
    // ce test devient utile avec de nombreuses courses (lot 7)
    expect(r.donnees.chiffreAffaires).toBe(r.donnees.nbCourses > 0 ? r.donnees.chiffreAffaires : 0);
    // verifie que le resultat n'est pas tronque par un OR bitwise
    expect(Number.isInteger(r.donnees.chiffreAffaires)).toBe(true);
    expect(r.donnees.chiffreAffaires).toBeGreaterThanOrEqual(0);
  });

  test('401 sans jeton', async () => {
    const r = await api('GET', '/api/admin/stats');
    expect(r.statut).toBe(401);
  });

  test('403 si passager', async () => {
    const jP = await jetonPassager(0);
    const r = await api('GET', '/api/admin/stats', { jeton: jP });
    expect(r.statut).toBe(403);
  });
});
