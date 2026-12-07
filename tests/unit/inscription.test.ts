/**
 * Lot 3 - Tests unitaires : validation inscription chauffeur (F1)
 * Risque R4
 * Oracle : exigences EF-CHF-01 a 11 du cahier des charges
 * Tolerance : 0 (booleens)
 * Horloge D0 = 2026-11-23T12:00:00Z (13h00 Douala)
 */
import { describe, expect, test } from 'vitest';
import {
  nomValide,
  telephoneValide,
  motDePasseValide,
  permisValide,
  plaqueValide,
  validerChauffeur,
} from '@/domain/validation';

const D0 = new Date('2026-11-23T12:00:00Z'); // date de reference

// Charge de reference valide (un seul champ change par test)
const BASE = {
  nom: 'Paul Ngo',
  telephone: '+237699123456',
  motDePasse: 'motdepasse-1',
  permis: 'LT1234567',
  plaque: 'LT 123 AB',
  dateNaissance: '1995-06-15',
  anneeMoto: 2022,
  position: { lat: 4.0511, lon: 9.7679 },
};

// --- Nom (EF-CHF-01) ---
describe('nomValide - valides', () => {
  test.each([
    ['Paul Ngo',       'NOM-V1 : lettres et espace'],
    ["Herve N'Diaye",  'NOM-V2 : apostrophe'],
    ['Jean-Paul',      'NOM-V3 : tiret'],
    ['Al',             'NOM-V5 : limite basse 2 caracteres'],
    ['A'.repeat(50),   'NOM-V6 : limite haute 50 caracteres'],
  ])('%s (%s)', (nom) => {
    expect(nomValide(nom)).toBe(true);
  });
});

describe('nomValide - invalides', () => {
  test.each([
    ['A',              'NOM-I1 : 1 caractere'],
    ['A'.repeat(51),   'NOM-I2 : 51 caracteres'],
    ['',               'NOM-I3 : vide'],
    ['1Paul',          'NOM-I4 : commence par un chiffre'],
    ['-Paul',          'NOM-I5 : commence par tiret'],
    ["'Paul",          'NOM-I5 : commence par apostrophe'],
    ['Paul2',          'NOM-I6 : contient un chiffre'],
    ['<script>',       'NOM-I7 : injection HTML'],
    ['Paul\uD83D\uDE00','NOM-I8 : emoji'],
    [12345,            'NOM-I9 : type number'],
    [null,             'NOM-I9 : null'],
  ])('%s (%s)', (nom, _d) => {
    expect(nomValide(nom)).toBe(false);
  });
});

// --- Telephone (EF-CHF-02) ---
describe('telephoneValide - valides', () => {
  test.each([
    ['+237699123456', 'TEL-V1 : premier chiffre 6'],
    ['+237299123456', 'TEL-V2 : premier chiffre 2'],
  ])('%s (%s)', (tel) => {
    expect(telephoneValide(tel)).toBe(true);
  });
});

describe('telephoneValide - invalides', () => {
  test.each([
    ['699123456',       'TEL-I1 : sans indicatif'],
    ['+23769912345',    'TEL-I2 : 8 chiffres'],
    ['+2376991234567',  'TEL-I3 : 10 chiffres'],
    ['+237599123456',   'TEL-I4 : premier chiffre 5'],
    ['+237799123456',   'TEL-I4 : premier chiffre 7'],
    ['+237 699 123 456','TEL-I5 : avec espaces'],
    ['237699123456',    'TEL-I6 : sans +'],
    ['+237A99123456',   'TEL-I7 : lettre a la place chiffre'],
    ['',                'TEL-I8 : vide'],
    [null,              'TEL-I8 : null'],
  ])('%s (%s)', (tel, _d) => {
    expect(telephoneValide(tel)).toBe(false);
  });
});

// --- Mot de passe (EF-CHF-03) ---
describe('motDePasseValide', () => {
  test('MDP-V1 : 8 caracteres -> valide', () => {
    expect(motDePasseValide('abcdefg1')).toBe(true);
  });
  test('MDP-V2 : 8 caracteres accentues -> valide', () => {
    // 8 caracteres Unicode, peu importe le nombre d'octets
    expect(motDePasseValide('\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9')).toBe(true);
  });
  test('MDP-I1 : 7 caracteres -> invalide', () => {
    expect(motDePasseValide('abcdef1')).toBe(false);
  });
  test('MDP-I2 : 7 caracteres accentues -> invalide', () => {
    expect(motDePasseValide('\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9')).toBe(false);
  });
  test('MDP-I3 : vide -> invalide', () => {
    expect(motDePasseValide('')).toBe(false);
  });
  test('MDP-I3 : null -> invalide', () => {
    expect(motDePasseValide(null)).toBe(false);
  });
});

// --- Permis (EF-CHF-04) ---
describe('permisValide - valides', () => {
  test.each([
    ['LT1234567', 'PER-V1 : exemple cahier'],
    ['AA0000000', 'PER-V2 : bornes basses'],
    ['ZZ9999999', 'PER-V2 : bornes hautes'],
  ])('%s (%s)', (p) => {
    expect(permisValide(p)).toBe(true);
  });
});

describe('permisValide - invalides', () => {
  test.each([
    ['lt1234567',  'PER-I1 : minuscules'],
    ['Lt1234567',  'PER-I2 : casse mixte'],
    ['T1234567',   'PER-I3 : 1 lettre'],
    ['LTA1234567', 'PER-I4 : 3 lettres'],
    ['LT123456',   'PER-I5 : 6 chiffres'],
    ['LT12345678', 'PER-I6 : 8 chiffres'],
    ['12LT34567',  'PER-I7 : chiffres avant lettres'],
    ['LT 1234567', 'PER-I8 : espace'],
    ['',           'PER-I9 : vide'],
    [null,         'PER-I9 : null'],
  ])('%s (%s)', (p, _d) => {
    expect(permisValide(p)).toBe(false);
  });
});

// --- Plaque (EF-CHF-05) ---
describe('plaqueValide - valides', () => {
  test.each([
    ['LT 123 AB',   'PLA-V1 : 3 chiffres'],
    ['CE 4567 CD',  'PLA-V2 : 4 chiffres'],
  ])('%s (%s)', (p) => {
    expect(plaqueValide(p)).toBe(true);
  });
});

describe('plaqueValide - invalides', () => {
  test.each([
    ['LT 12 AB',    'PLA-I1 : 2 chiffres'],
    ['LT 12345 AB', 'PLA-I2 : 5 chiffres'],
    ['LT123AB',     'PLA-I3 : sans espaces'],
    ['lt 123 ab',   'PLA-I4 : minuscules'],
    ['L 123 AB',    'PLA-I5 : 1 lettre debut'],
    ['LT 123 ABC',  'PLA-I6 : 3 lettres fin'],
    ['LT  123 AB',  'PLA-I7 : double espace'],
    ['LT-123-AB',   'PLA-I8 : tirets'],
    ['',            'PLA-I9 : vide'],
    [null,          'PLA-I9 : null'],
  ])('%s (%s)', (p, _d) => {
    expect(plaqueValide(p)).toBe(false);
  });
});

// --- Date de naissance et age (EF-CHF-06) via validerChauffeur ---
// DEFAUT ATTENDU : ageRevolu() ne verifie pas si l'anniversaire est passe
// -> DN-I1 et DN-F1/F2 echouent sur cette version (ANO)
describe('validerChauffeur - date de naissance', () => {
  test('DN-V1 : 21 ans le jour meme -> valide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-11-23' }, D0);
    expect(e.dateNaissance).toBeUndefined();
  });

  test('DN-V2 : 21 ans et 1 jour -> valide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-11-22' }, D0);
    expect(e.dateNaissance).toBeUndefined();
  });

  test('DN-V3 : 31 ans -> valide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '1995-06-15' }, D0);
    expect(e.dateNaissance).toBeUndefined();
  });

  // exemple du cahier : 24/11/2005 n'a pas 21 ans le 23/11/2026
  test('ANO-DN-I1 : 21 ans demain (exemple cahier) -> invalide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-11-24' }, D0);
    expect(e.dateNaissance).toBeDefined();
  });

  test('DN-I2 : 20 ans -> invalide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2006-11-23' }, D0);
    expect(e.dateNaissance).toBeDefined();
  });

  test('DN-I3 : date future -> invalide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2030-01-01' }, D0);
    expect(e.dateNaissance).toBeDefined();
  });

  test('DN-I4 : date impossible (30 fevrier) -> invalide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-02-30' }, D0);
    expect(e.dateNaissance).toBeDefined();
  });

  test('DN-I5 : format incorrect -> invalide', () => {
    const e = validerChauffeur({ ...BASE, dateNaissance: '24/11/2005' }, D0);
    expect(e.dateNaissance).toBeDefined();
  });

  // Fuseau : minuit a Douala = 23h00 UTC le 23/11
  // A cette heure, on est le 24/11 a Douala -> 2005-11-24 a maintenant 21 ans
  test('ANO-DN-F1 : minuit Douala -> ne24/11/2005 a 21 ans le 24/11/2026', () => {
    const minuitDouala = new Date('2026-11-23T23:00:00Z'); // = 00:00 Douala le 24/11
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-11-24' }, minuitDouala);
    expect(e.dateNaissance).toBeUndefined();
  });

  test('ANO-DN-F2 : 23h59 Douala -> ne24/11/2005 n\'a pas encore 21 ans', () => {
    const avantMinuit = new Date('2026-11-23T22:59:59Z'); // = 23:59:59 Douala
    const e = validerChauffeur({ ...BASE, dateNaissance: '2005-11-24' }, avantMinuit);
    expect(e.dateNaissance).toBeDefined();
  });
});

// --- Annee de la moto (EF-CHF-07) ---
// Annee courante a D0 = 2026, plage valide 2017 a 2026
describe('validerChauffeur - annee moto', () => {
  test.each([
    [2026, true,  'MOTO-V1 : annee courante'],
    [2017, true,  'MOTO-V2 : courante-9'],
    [2022, true,  'MOTO-V3 : nominal'],
    [2027, false, 'MOTO-I1 : annee suivante'],
    [2016, false, 'MOTO-I2 : courante-10'],
    [0,    false, 'MOTO-I3 : zero'],
    [-1,   false, 'MOTO-I3 : negatif'],
  ])('anneeMoto=%i -> erreur=%s (%s)', (annee, valide) => {
    const e = validerChauffeur({ ...BASE, anneeMoto: annee }, D0);
    if (valide) {
      expect(e.anneeMoto).toBeUndefined();
    } else {
      expect(e.anneeMoto).toBeDefined();
    }
  });

  test('MOTO-I4 : non entier (2020.5) -> invalide', () => {
    const e = validerChauffeur({ ...BASE, anneeMoto: 2020.5 as any }, D0);
    expect(e.anneeMoto).toBeDefined();
  });

  test('MOTO-I5 : chaine -> invalide', () => {
    const e = validerChauffeur({ ...BASE, anneeMoto: 'abc' as any }, D0);
    expect(e.anneeMoto).toBeDefined();
  });

  // Fuseau : nouvel an Douala = 2026-12-31T23:00:00Z -> plage 2018-2027
  test('MOTO-F1a : nouvel an Douala, 2027 valide', () => {
    const nouvelAn = new Date('2026-12-31T23:30:00Z'); // 00:30 le 01/01/2027 a Douala
    const e = validerChauffeur({ ...BASE, anneeMoto: 2027 }, nouvelAn);
    expect(e.anneeMoto).toBeUndefined();
  });

  test('MOTO-F1b : nouvel an Douala, 2017 invalide', () => {
    const nouvelAn = new Date('2026-12-31T23:30:00Z');
    const e = validerChauffeur({ ...BASE, anneeMoto: 2017 }, nouvelAn);
    expect(e.anneeMoto).toBeDefined();
  });
});

// --- G1 : tous les champs invalides a la fois (EF-CHF-09) ---
describe('validerChauffeur - G1 tous invalides', () => {
  test('renvoie une erreur pour chacun des 8 champs', () => {
    const e = validerChauffeur({
      nom: '1',
      telephone: '699',
      motDePasse: 'abc',
      permis: 'x',
      plaque: 'x',
      dateNaissance: '2030-01-01',
      anneeMoto: 1900,
      position: { lat: 200, lon: 500 },
    }, D0);
    const champs = ['nom', 'telephone', 'motDePasse', 'permis', 'plaque', 'dateNaissance', 'anneeMoto', 'position'];
    for (const champ of champs) {
      expect(e[champ], `champ manquant : ${champ}`).toBeDefined();
    }
  });
});

// --- G2 : chauffeur cree avec valeurs initiales correctes (EF-CHF-11) ---
// Ce cas se verifie au niveau API (lot 4) car il faut lire GET /api/chauffeurs/:id

// --- Performance de validation (ENF-PERF-04) ---
// Aucune validation ne doit prendre plus de 50 ms
describe('nomValide - performance (ENF-PERF-04)', () => {
  test('NOM-I10 : 1 million de caracteres valides en < 50ms', () => {
    const longNom = 'a'.repeat(1_000_000);
    const debut = Date.now();
    nomValide(longNom);
    expect(Date.now() - debut).toBeLessThan(50);
  });

  test('NOM-I10 : chaine avec injection en < 50ms', () => {
    const injection = "Robert'); DROP TABLE x;--".repeat(10000);
    const debut = Date.now();
    nomValide(injection);
    expect(Date.now() - debut).toBeLessThan(50);
  });
});
