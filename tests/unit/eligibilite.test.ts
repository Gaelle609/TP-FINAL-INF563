/**
 * Lot 3 - Tests unitaires : eligibilite et choix du chauffeur (F4)
 * Risque R6
 * Regle du cahier EF-ATT-01 :
 *   eligible = C1(disponible) ET C2(non suspendu) ET C3(<=3000m) ET (C4(note>=4.0) OU C5(<10 courses))
 * Oracle : table de decision et MC/DC construits depuis le cahier
 * Tolerance : 0 (booleens et identifiants)
 */
import { describe, expect, test } from 'vitest';
import { estEligible, choisirChauffeur, noteMoyenne } from '@/domain/regles';
import type { Chauffeur } from '@/domain/modeles';

// Fabrique un chauffeur minimal pour les tests
function chauffeur(overrides: Partial<Chauffeur>): Chauffeur {
  return {
    id: 'ch-test',
    nom: 'Test',
    telephone: '+237699000099',
    permis: 'LT1234567',
    plaque: 'LT 123 AB',
    dateNaissance: '1990-01-01',
    anneeMoto: 2020,
    position: { lat: 4.0511, lon: 9.7679 },
    disponible: true,
    suspendu: false,
    avertissements: 0,
    nbCourses: 12,
    notes: [4, 5, 5],  // moyenne 4.67 >= 4.0
    revenusNets: 0,
    ...overrides,
  };
}

// Depart loin de tous les chauffeurs de demo (equateur)
const DEPART_LOIN = { lat: 0, lon: 0 };
// Depart proche : meme position que le chauffeur par defaut
const DEPART_PROCHE = { lat: 4.0511, lon: 9.7679 };

// --- Table de decision (EF-ATT-01) ---
describe('estEligible - table de decision', () => {

  // R1 : indisponible -> non eligible (C1=N)
  test('ELI-1 : indisponible', () => {
    const c = chauffeur({ disponible: false, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });

  // R2 : suspendu -> non eligible (C2=N)
  // DEFAUT ATTENDU : le code fait (proche && bienNote || nouveau)
  // un chauffeur suspendu avec <10 courses passe quand meme -> ANO
  test('ELI-2 : suspendu, note ok', () => {
    const c = chauffeur({ suspendu: true, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });

  // R3 : trop loin -> non eligible (C3=N)
  test('ELI-3 : a 5000m (hors rayon 3km)', () => {
    // 0.04497 degres ~ 5000m sur un meridien
    const c = chauffeur({ position: { lat: 4.0511 + 0.04497, lon: 9.7679 } });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });

  // R4 : note < 4.0 ET >= 10 courses -> non eligible (C4=N, C5=N)
  test('ELI-4 : note 3.3, 11 courses (profil chf-2)', () => {
    const c = chauffeur({ notes: [3, 3, 4], nbCourses: 11, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });

  // R5 : disponible, non suspendu, proche, note >= 4.0 -> eligible (C4=O)
  test('ELI-5 : note 4.6, 12 courses (profil chf-1)', () => {
    const c = chauffeur({ notes: [4, 5, 5], nbCourses: 12, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(true);
  });

  // R6 : disponible, non suspendu, proche, sans note, 0 course -> eligible (C5=O, nouveau)
  test('ELI-6 : nouveau chauffeur sans note, 0 course (profil chf-3)', () => {
    const c = chauffeur({ notes: [], nbCourses: 0, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(true);
  });

  // R5 encore : note 4.7, 3 courses
  test('ELI-7 : note 4.7, 3 courses (profil chf-4)', () => {
    const c = chauffeur({ notes: [4, 5, 5], nbCourses: 3, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(true);
  });
});

// --- Valeurs limites sur la distance ---
describe('estEligible - limites distance', () => {
  // 2999m : ~0.02697 degres de latitude
  test('ELI-L1 : a 2999m -> eligible', () => {
    const c = chauffeur({ notes: [5], nbCourses: 12, position: { lat: 0, lon: 0 } });
    const depart = { lat: 0.02697, lon: 0 };
    expect(estEligible(c, depart)).toBe(true);
  });

  // 3001m : ~0.02699 degres
  test('ELI-L2 : a 3001m -> non eligible', () => {
    const c = chauffeur({ notes: [5], nbCourses: 12, position: { lat: 0, lon: 0 } });
    const depart = { lat: 0.02699, lon: 0 };
    expect(estEligible(c, depart)).toBe(false);
  });

  // 3000m exactement : eligible (borne incluse "3 km au plus")
  // On passe la distance directement via un chauffeur positionne a 0 et un depart calcule
  // Note : 3000m = 0.026964... degres; on approche avec une fonction auxiliaire de reference
  test('ELI-L3 : a 3000m exactement -> eligible', () => {
    // 3000 / 6371000 * (180/PI) = 0.026964...
    const deltaLat = (3000 / 6371000) * (180 / Math.PI);
    const c = chauffeur({ notes: [5], nbCourses: 12, position: { lat: 0, lon: 0 } });
    const depart = { lat: deltaLat, lon: 0 };
    // La distance reelle est <= 3000m -> eligible
    expect(estEligible(c, depart)).toBe(true);
  });
});

// --- Valeurs limites sur la note ---
describe('estEligible - limites note', () => {
  // note moyenne exactement 4.0 -> eligible
  test('ELI-L4 : note moyenne 4.0 (notes [3,5]), 12 courses', () => {
    const c = chauffeur({ notes: [3, 5], nbCourses: 12, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(true);
  });

  // note moyenne 3.9 -> non eligible
  test('ELI-L5 : note moyenne ~3.9 (neuf 4 et un 3), 12 courses', () => {
    const c = chauffeur({ notes: [4, 4, 4, 4, 4, 4, 4, 4, 4, 3], nbCourses: 12, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });
});

// --- Valeurs limites sur le nombre de courses (nouveau chauffeur) ---
describe('estEligible - limites nouveau chauffeur', () => {
  // 9 courses, note 3.3 -> encore nouveau -> eligible
  test('ELI-L6 : 9 courses, note 3.3 -> eligible (nouveau)', () => {
    const c = chauffeur({ notes: [3, 3, 4], nbCourses: 9, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(true);
  });

  // 10 courses, note 3.3 -> plus nouveau, note insuffisante -> non eligible
  test('ELI-L7 : 10 courses, note 3.3 -> non eligible', () => {
    const c = chauffeur({ notes: [3, 3, 4], nbCourses: 10, position: DEPART_PROCHE });
    expect(estEligible(c, DEPART_PROCHE)).toBe(false);
  });
});

// --- MC/DC sur la condition d'eligibilite ---
// Formule : eligible = A ET B ET C ET (D OU E)
// A = disponible, B = non suspendu, C = distance <= 3000m
// D = note >= 4.0,  E = courses < 10
//
// Jeu minimal T1-T6 (n+1 = 6 tests) depuis BendSkinGo_MCDC_eligibilite.txt :
//   Paire A : (T1,T2) - seul A change
//   Paire B : (T1,T3) - seul B change
//   Paire C : (T1,T4) - seul C change
//   Paire D : (T1,T5) - seul D change
//   Paire E : (T6,T5) - seul E change (E ne compte que si D est faux)
//
// ELI-L3 tue le mutant M10 (borne exacte 3000m) que les 6 tests ne tuent pas.
describe('estEligible - MC/DC', () => {

  // T1 : A=V B=V C=V D=V E=F -> eligible (base)
  test('MC/DC T1 : disponible, non suspendu, 2999m, note 4.0, 10 courses -> eligible', () => {
    const c = chauffeur({ disponible: true, suspendu: false, notes: [4, 4], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02697, lon: 0 })).toBe(true);
  });

  // T2 : A=F B=V C=V D=V E=F -> non eligible (A bascule)
  test('MC/DC T2 : indisponible -> non eligible (A bascule)', () => {
    const c = chauffeur({ disponible: false, suspendu: false, notes: [4, 4], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02697, lon: 0 })).toBe(false);
  });

  // T3 : A=V B=F C=V D=V E=F -> non eligible (B bascule)
  test('MC/DC T3 : suspendu -> non eligible (B bascule)', () => {
    const c = chauffeur({ disponible: true, suspendu: true, notes: [4, 4], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02697, lon: 0 })).toBe(false);
  });

  // T4 : A=V B=V C=F D=V E=F -> non eligible (C bascule), 3001m
  test('MC/DC T4 : a 3001m -> non eligible (C bascule)', () => {
    const c = chauffeur({ disponible: true, suspendu: false, notes: [4, 4], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02699, lon: 0 })).toBe(false);
  });

  // T5 : A=V B=V C=V D=F E=F -> non eligible (D et E faux)
  // note moyenne 3.9 = [4,4,4,4,4,4,4,4,4,3] / 10 ; 10 courses -> pas nouveau
  test('MC/DC T5 : note 3.9, 10 courses -> non eligible (D=F E=F)', () => {
    const c = chauffeur({ disponible: true, suspendu: false,
      notes: [4, 4, 4, 4, 4, 4, 4, 4, 4, 3], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02697, lon: 0 })).toBe(false);
  });

  // T6 : A=V B=V C=V D=F E=V -> eligible (E bascule vs T5)
  // memes valeurs que T5 sauf nbCourses = 9 -> encore nouveau
  test('MC/DC T6 : note 3.9, 9 courses -> eligible (E bascule)', () => {
    const c = chauffeur({ disponible: true, suspendu: false,
      notes: [4, 4, 4, 4, 4, 4, 4, 4, 4, 3], nbCourses: 9,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: 0.02697, lon: 0 })).toBe(true);
  });

  // ELI-L3 : borne exacte 3000m -> eligible ("3 km au plus", borne incluse)
  // tue le mutant M10 (< 3000 au lieu de <= 3000) que T1-T6 ne tuent pas
  test('MC/DC ELI-L3 : exactement 3000m -> eligible (borne incluse)', () => {
    const deltaLat = (3000 / 6371000) * (180 / Math.PI);
    const c = chauffeur({ disponible: true, suspendu: false, notes: [4, 4], nbCourses: 10,
      position: { lat: 0, lon: 0 } });
    expect(estEligible(c, { lat: deltaLat, lon: 0 })).toBe(true);
  });
});

// --- noteMoyenne ---
describe('noteMoyenne', () => {
  test('sans notes -> null', () => {
    expect(noteMoyenne({ notes: [] })).toBeNull();
  });
  test('une seule note', () => {
    expect(noteMoyenne({ notes: [4] })).toBe(4);
  });
  test('moyenne de [3,5] = 4.0', () => {
    expect(noteMoyenne({ notes: [3, 5] })).toBe(4);
  });
});

// --- choisirChauffeur ---
describe('choisirChauffeur', () => {
  test('SEL-1 : le plus proche est choisi', () => {
    const proche = chauffeur({ id: 'ch-proche', position: { lat: 0.001, lon: 0 } });
    const loin   = chauffeur({ id: 'ch-loin',   position: { lat: 0.010, lon: 0 } });
    const choisi = choisirChauffeur([loin, proche], { lat: 0, lon: 0 });
    expect(choisi?.id).toBe('ch-proche');
  });

  test('SEL-2 : egalite de distance -> plus petit identifiant', () => {
    const c1 = chauffeur({ id: 'ch-aaa', position: { lat: 0.001, lon: 0 } });
    const c2 = chauffeur({ id: 'ch-zzz', position: { lat: 0.001, lon: 0 } });
    const choisi = choisirChauffeur([c2, c1], { lat: 0, lon: 0 });
    expect(choisi?.id).toBe('ch-aaa');
  });

  test('SEL-3 : aucun eligible -> null', () => {
    const c = chauffeur({ disponible: false, position: DEPART_PROCHE });
    expect(choisirChauffeur([c], DEPART_PROCHE)).toBeNull();
  });
});
