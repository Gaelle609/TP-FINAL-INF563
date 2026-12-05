/**
 * Lot 3 - Tests unitaires : tarif (F3)
 * Risques R5 (cout) et R1 (entrees non typees)
 * Oracle : calcul fait a la main depuis le cahier des charges
 * Tolerance : 0 FCFA (l'argent ne tolere aucun ecart)
 * Horloge de reference D0 = 2026-11-23T12:00:00Z = 13h00 a Douala (jour)
 */
import { describe, expect, test } from 'vitest';
import { tarif, tranchesKm, minutesAttente, estNuit, arrondiSuperieur, HorsZoneError } from '@/domain/tarif';

const JOUR = new Date('2026-11-23T12:00:00Z'); // 13h00 Douala -> jour
const NUIT = new Date('2026-11-23T21:00:00Z'); // 22h00 Douala -> nuit

// --- distance (famille B, attente=0, jour) ---
// Formule cahier : tranches = 0 si d<=1000, sinon ceil((d-1000)/500)
// sous-total = 300 + 75*tranches de 500m ; montant = max(500, arrondi superieur 25)
describe('tarif - distance (jour, attente 0)', () => {
  test.each([
    // [distanceM, tranches attendues, montant attendu]
    [0,      0,  500],  // D-1 : nulle
    [800,    0,  500],  // D-2 : exemple cahier, minimum
    [1000,   0,  500],  // D-3 : limite fin franchise
    [1001,   1,  500],  // D-4 : limite debut tranche 1 (375 -> minimum 500)
    [1500,   1,  500],  // D-5 : limite fin tranche 1
    [1501,   2,  500],  // D-6 : limite debut tranche 2 (450 -> minimum 500)
    [2000,   2,  500],  // D-7 : limite fin tranche 2
    [2001,   3,  525],  // D-8 : sous-total 525 depasse le minimum
    [2500,   3,  525],  // D-9 : fin tranche 3
    [2501,   4,  600],  // D-10 : debut tranche 4
    [2600,   4,  600],  // D-11 : exemple cahier
    [30000, 58, 4650],  // D-12 : distance maximale
  ])('d=%i m -> tranches=%i, montant=%i FCFA', (d, tranches, montant) => {
    const r = tarif(d, 0, JOUR);
    expect(r.montant).toBe(montant);
    expect(r.detail.tranches).toBe(tranches);
  });
});

// --- attente (famille B, d=2600m=4 tranches, jour) ---
// Formule cahier : minutes = 0 si a<=180, sinon ceil((a-180)/60)
describe('tarif - attente (jour, d=2600m)', () => {
  test.each([
    // [attenteSec, minutes attendues, montant attendu]
    [0,       0, 600],  // A-1
    [1,       0, 600],  // A-2 : dans la franchise
    [180,     0, 600],  // A-3 : limite fin franchise
    [181,     1, 625],  // A-4 : limite premiere seconde facturee
    [240,     1, 625],  // A-5 : fin minute 1
    [241,     2, 650],  // A-6 : limite debut minute 2
    [300,     2, 650],  // A-7 : fin minute 2
    [301,     3, 675],  // A-8 : debut minute 3
    [1000000, 16664, 417200], // A-9 : grande valeur, pas de debordement
  ])('attente=%i s -> minutes=%i, montant=%i FCFA', (a, minutes, montant) => {
    const r = tarif(2600, a, JOUR);
    expect(r.montant).toBe(montant);
    expect(r.detail.minutesAttente).toBe(minutes);
  });
});

// --- heure et fuseau (famille D, d=2600m, attente=0) ---
// Nuit si heure Douala >= 22h OU < 6h
// Jour=600 FCFA, Nuit=800 FCFA
// DEFAUT ATTENDU : heureLocale() utilise getHours() au lieu de l'heure Douala
// -> les tests H-7 a H-11 echouent sur cette version (ANO)
describe('tarif - heure et fuseau (d=2600m, attente=0)', () => {
  test.each([
    // [description, iso, montant]
    ['H-1 nominal midi Douala',          '2026-11-23T12:00:00+01:00', 600],
    ['H-2 derniere seconde de nuit',     '2026-11-23T05:59:59+01:00', 800],
    ['H-3 debut du jour 06:00',          '2026-11-23T06:00:00+01:00', 600],
    ['H-4 derniere seconde de jour',     '2026-11-23T21:59:59+01:00', 600],
    ['H-5 debut de la nuit 22:00',       '2026-11-23T22:00:00+01:00', 800],
    ['H-6 minuit Douala',                '2026-11-23T00:00:00+01:00', 800],
    ['H-7 22h Douala en UTC',            '2026-11-23T21:00:00Z',      800],
    ['H-8 21h59 Douala en UTC',          '2026-11-23T20:59:59Z',      600],
    ['H-9 06h00 Douala en UTC',          '2026-11-23T05:00:00Z',      600],
    ['H-10 05h59 Douala en UTC',         '2026-11-23T04:59:59Z',      800],
    ['H-11 00h30 Douala (jour suivant)', '2026-11-23T23:30:00Z',      800],
    ['H-12 UTC-5 -> 05h00 Douala',       '2026-11-24T04:00:00Z',      800],
    ['H-13 UTC-5 -> 07h00 Douala',       '2026-11-23T06:00:00Z',      600],
  ])('%s', (_desc, iso, montant) => {
    expect(tarif(2600, 0, new Date(iso)).montant).toBe(montant);
  });
});

// --- majoration de nuit et arrondi (famille B) ---
describe('tarif - majoration nuit et arrondi', () => {
  test.each([
    // [description, d, a, montant]
    ['N-1 exemple cahier : 600*1.3=780 -> 800',              2600,  0,   800],
    ['N-2 minimum apres majoration : 300*1.3=390->400->500', 800,   0,   500],
    ['N-3 450*1.3=585 -> 600',                               2000,  0,   600],
    ['N-4 625*1.3=812.5 -> 825',                             2900,  240, 825],
    ['N-5 500*1.3=650 : deja multiple de 25',                800,   660, 650],
    ['N-6 tranche limite en nuit : 600*1.3=780->800',        2501,  0,   800],
  ])('%s', (_desc, d, a, montant) => {
    expect(tarif(d, a, NUIT).montant).toBe(montant);
  });
});

// --- distance hors zone ---
describe('tarif - distance hors zone', () => {
  test('30001m lance HorsZoneError', () => {
    expect(() => tarif(30001, 0, JOUR)).toThrow(HorsZoneError);
  });
  test('30000m est accepte (limite incluse)', () => {
    expect(() => tarif(30000, 0, JOUR)).not.toThrow();
  });
});

// --- fonctions intermediaires ---
describe('tranchesKm', () => {
  test.each([
    [0,    0],
    [1000, 0],
    [1001, 1],
    [1500, 1],
    [1501, 2],
    [2600, 4],
  ])('d=%i -> tranches=%i', (d, t) => {
    expect(tranchesKm(d)).toBe(t);
  });
});

describe('minutesAttente', () => {
  test.each([
    [0,   0],
    [180, 0],
    [181, 1],
    [240, 1],
    [241, 2],
  ])('a=%i s -> minutes=%i', (a, m) => {
    expect(minutesAttente(a)).toBe(m);
  });
});

describe('arrondiSuperieur', () => {
  test.each([
    [600, 600],  // deja multiple de 25
    [601, 625],
    [780, 800],
    [812, 825],
    [650, 650],
  ])('%i -> %i', (val, attendu) => {
    expect(arrondiSuperieur(val)).toBe(attendu);
  });
});

// --- estNuit ---
describe('estNuit', () => {
  test.each([
    ['2026-11-23T21:00:00Z', true,  '22h00 Douala -> nuit'],
    ['2026-11-23T20:59:59Z', false, '21h59 Douala -> jour'],
    ['2026-11-23T05:00:00Z', false, '06h00 Douala -> jour'],
    ['2026-11-23T04:59:59Z', true,  '05h59 Douala -> nuit'],
  ])('%s -> %s (%s)', (iso, attendu) => {
    expect(estNuit(new Date(iso))).toBe(attendu);
  });
});
