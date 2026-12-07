/**
 * Lot 4 - Tests API : estimation d'une course (F3)
 * Route : POST /api/estimations
 * Risques R5 (cout) et R1 (entrees non typees)
 * Oracle : cahier EF-TAR-01 a 09
 * Solutions manufacturees : points sur un meridien (lat seule varie)
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser } from '../helpers/api';

beforeEach(reinitialiser);

// Coordonnees calculees sur le meridien (lon=0) pour obtenir des distances exactes
// distance brute = deltaLat * 6371000 * PI/180 ; distanceM = round(brute * 1.25)
const P0 = { lat: 0, lon: 0 };
const JOUR = '2026-11-23T12:00:00Z'; // 13h00 Douala -> jour
const NUIT = '2026-11-23T21:00:00Z'; // 22h00 Douala -> nuit

// ------------------------------------------------------------------ cas nominaux
describe('POST /api/estimations - cas nominaux (famille B)', () => {

  test.each([
    // [description, arrivee.lat, distanceM, montant, maintenant]
    ['API-1 : 800m, jour, 0s -> 500', 0.005755, 800, 500, JOUR],
    ['API-2 : 2600m, jour, 0s -> 600', 0.018705, 2600, 600, JOUR],
    ['API-4 : 0m (meme point) -> 500 minimum', 0, 0, 500, JOUR],
  ])('%s', async (_desc, lat, distanceM, montant, maintenant) => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat, lon: 0 } },
      maintenant,
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.distanceM).toBe(distanceM);
    expect(r.donnees.montant).toBe(montant);
    expect(r.donnees.montant % 25).toBe(0); // arrondi au multiple de 25
  });

  // DEFAUT : minutesAttente calcule a - 180/60 (secondes) au lieu de (a-180)/60 (minutes)
  test('ANO-TAR-04 : 2900m, 240s attente, jour -> 625', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.020864, lon: 0 }, attenteSec: 240 },
      maintenant: JOUR,
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.distanceM).toBe(2900);
    expect(r.donnees.montant).toBe(625);
    expect(r.donnees.detail.minutesAttente).toBe(1);
  });

  // API-5 : symetrie d(A,B) = d(B,A)
  test('API-5 : symetrie - inverser depart et arrivee donne la meme distance', async () => {
    const r1 = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.018705, lon: 0 } }, maintenant: JOUR,
    });
    const r2 = await api('POST', '/api/estimations', {
      corps: { depart: { lat: 0.018705, lon: 0 }, arrivee: P0 }, maintenant: JOUR,
    });
    expect(r1.statut).toBe(200);
    expect(r2.statut).toBe(200);
    expect(r1.donnees.distanceM).toBe(r2.donnees.distanceM);
    expect(r1.donnees.montant).toBe(r2.donnees.montant);
  });

  // Nuit : 2600m -> 600 * 1.3 = 780 -> 800
  // DEFAUT ATTENDU : estNuit utilise getHours() UTC -> retourne 600 au lieu de 800
  test('ANO-H5 : 2600m a 22h00 Douala -> 800 FCFA (nuit)', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.018705, lon: 0 } },
      maintenant: '2026-11-23T21:00:00Z', // 22h00 Douala
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.montant).toBe(800);
  });

  // Reponse complete (EF-TAR-09) : distanceM, montant, detail
  test('reponse contient distanceM, montant, detail (tranches, minutesAttente, nuit)', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.018705, lon: 0 } }, maintenant: JOUR,
    });
    expect(r.statut).toBe(200);
    expect(typeof r.donnees.distanceM).toBe('number');
    expect(typeof r.donnees.montant).toBe('number');
    expect(typeof r.donnees.detail.tranches).toBe('number');
    expect(typeof r.donnees.detail.minutesAttente).toBe('number');
    expect(typeof r.donnees.detail.nuit).toBe('boolean');
  });
});

// ------------------------------------------------------------------ distance hors zone
describe('POST /api/estimations - hors zone -> 422', () => {

  // API-6 : Douala -> Yaounde (~242km > 30000m)
  test('API-6 : Douala -> Yaounde -> 422', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: { lat: 4.0511, lon: 9.7679 }, arrivee: { lat: 3.8480, lon: 11.5021 } },
      maintenant: JOUR,
    });
    expect(r.statut).toBe(422);
  });
});

// ------------------------------------------------------------------ entrees invalides (R1, EF-TAR-08)
describe('POST /api/estimations - entrees invalides -> 400', () => {

  test.each([
    ['INV-1 : latitude texte',    { depart: { lat: 'abc', lon: 0 }, arrivee: P0 }],
    ['INV-2 : coordonnee null',   { depart: { lat: null, lon: 0 }, arrivee: P0 }],
    ['INV-3 : latitude hors globe', { depart: { lat: 200, lon: 0 }, arrivee: P0 }],
    ['INV-4 : attente negative',  { depart: P0, arrivee: P0, attenteSec: -1 }],
    ['INV-5 : attente decimale',  { depart: P0, arrivee: P0, attenteSec: 1.5 }],
    ['INV-6 : attente texte',     { depart: P0, arrivee: P0, attenteSec: 'abc' }],
  ])('%s', async (_desc, corps) => {
    const r = await api('POST', '/api/estimations', { corps, maintenant: JOUR });
    expect(r.statut).toBe(400);
  });

  // INV-7 : attente absente -> prise a 0 -> 200
  test('INV-7 : attente absente -> 200 (defaut 0)', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.018705, lon: 0 } }, maintenant: JOUR,
    });
    expect(r.statut).toBe(200);
  });
});

// ------------------------------------------------------------------ accessible sans connexion
describe('POST /api/estimations - accessible sans jeton', () => {
  test('200 sans jeton', async () => {
    const r = await api('POST', '/api/estimations', {
      corps: { depart: P0, arrivee: { lat: 0.018705, lon: 0 } }, maintenant: JOUR,
    });
    expect(r.statut).toBe(200);
  });
});
