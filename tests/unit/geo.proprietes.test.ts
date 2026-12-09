import { describe, expect, test } from 'vitest';
import { distance, longueurTrace, type Point } from '@/domain/geo';

const RAYON_TERRE_M = 6_371_000;
const DEGRES_PAR_RADIAN = 180 / Math.PI;

function pointsDeterministes(nombre: number): Point[] {
  return Array.from({ length: nombre }, (_, i) => ({
    lat: -89.5 + ((i * 73.123) % 179),
    lon: -179.5 + ((i * 137.117) % 359),
  }));
}

function distanceReference(a: Point, b: Point): number {
  const latA = (a.lat * Math.PI) / 180;
  const latB = (b.lat * Math.PI) / 180;
  const deltaLat = latB - latA;
  const deltaLon = ((b.lon - a.lon) * Math.PI) / 180;
  const haversine = Math.sin(deltaLat / 2) ** 2
    + Math.cos(latA) * Math.cos(latB) * Math.sin(deltaLon / 2) ** 2;
  return 2 * RAYON_TERRE_M
    * Math.atan2(Math.sqrt(haversine), Math.sqrt(Math.max(0, 1 - haversine)));
}

function expectDistanceProche(obtenue: number, attendue: number) {
  expect(Number.isFinite(obtenue)).toBe(true);
  const tolerance = attendue < 1 ? 1e-9 : attendue * 1e-9;
  expect(Math.abs(obtenue - attendue)).toBeLessThanOrEqual(tolerance);
}

describe('distance géodésique', () => {
  const points = pointsDeterministes(2_000);

  test('ANO-GEO-REFLEXIVITE : d(A, A) vaut zéro pour 2 000 points', () => {
    for (const point of points) {
      expect(distance(point, point), `point ${JSON.stringify(point)}`).toBe(0);
    }
  });

  test('correspond à une référence Haversine sur 2 000 paires', () => {
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i * 791 + 137) % points.length];
      expectDistanceProche(distance(a, b), distanceReference(a, b));
    }
  });

  test('respecte la symétrie et l’inégalité triangulaire sur 1 000 triplets', () => {
    for (let i = 0; i < 1_000; i++) {
      const a = points[i];
      const b = points[(i * 791 + 137) % points.length];
      const c = points[(i * 613 + 821) % points.length];
      const ab = distance(a, b);
      const ba = distance(b, a);
      const ac = distance(a, c);
      const cb = distance(c, b);

      expect(ab).toBe(ba);
      expect(ab).toBeLessThanOrEqual(ac + cb + 1e-6);
    }
  });

  test.each([
    ['un degré de latitude', { lat: 0, lon: 0 }, { lat: 1, lon: 0 }, RAYON_TERRE_M * Math.PI / 180],
    ['un degré de longitude à l’équateur', { lat: 0, lon: 0 }, { lat: 0, lon: 1 }, RAYON_TERRE_M * Math.PI / 180],
    ['les antipodes sur un méridien', { lat: 90, lon: 0 }, { lat: -90, lon: 0 }, Math.PI * RAYON_TERRE_M],
  ])('solution manufacturée : %s', (_description, a, b, attendue) => {
    expectDistanceProche(distance(a, b), attendue);
  });
});

describe('longueur facturée d’une trace GPS', () => {
  test('une trace sur un méridien donne la longueur construite', () => {
    const latitude = (2_600 / RAYON_TERRE_M) * DEGRES_PAR_RADIAN;

    expect(longueurTrace([{ lat: 0, lon: 0 }, { lat: latitude, lon: 0 }])).toBe(2_600);
  });

  test('additionne les segments avant l’arrondi final au mètre', () => {
    const latitudeParSegment = (100.4 / RAYON_TERRE_M) * DEGRES_PAR_RADIAN;
    const trace = [
      { lat: 0, lon: 0 },
      { lat: latitudeParSegment, lon: 0 },
      { lat: 2 * latitudeParSegment, lon: 0 },
    ];

    expect(longueurTrace(trace)).toBe(201);
  });
});
