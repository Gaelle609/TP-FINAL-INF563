/**
 * Lot 3 - Tests unitaires : regles d'annulation domaine (F6)
 * Risque R8
 * Oracle : table de decision du cahier (regles R1 a R5)
 * Tolerance : 0 FCFA
 *
 * Table du cahier :
 * R1 passager, DEMANDEE, sans objet       -> frais 0, pas d'avertissement
 * R2 passager, ACCEPTEE, < 120s          -> frais 0, pas d'avertissement
 * R3 passager, ACCEPTEE, >= 120s         -> frais 200, pas d'avertissement
 * R4 passager, ARRIVEE,  quelconque      -> frais 300, pas d'avertissement
 * R5 chauffeur, ACCEPTEE ou ARRIVEE      -> frais 0, +1 avertissement
 */
import { describe, expect, test } from 'vitest';
import { decisionAnnulation, doitEtreSuspendu } from '@/domain/regles';

describe('decisionAnnulation - passager', () => {

  test('R1 : DEMANDEE -> frais 0, pas d\'avertissement', () => {
    const d = decisionAnnulation('passager', 'DEMANDEE', null);
    expect(d.fraisPassager).toBe(0);
    expect(d.avertissementChauffeur).toBe(false);
  });

  test('R2 : ACCEPTEE, 0s -> frais 0', () => {
    const d = decisionAnnulation('passager', 'ACCEPTEE', 0);
    expect(d.fraisPassager).toBe(0);
  });

  test('R2 : ACCEPTEE, 119s -> frais 0', () => {
    const d = decisionAnnulation('passager', 'ACCEPTEE', 119);
    expect(d.fraisPassager).toBe(0);
  });

  test('R2 limite : ACCEPTEE, 119.999s -> frais 0', () => {
    const d = decisionAnnulation('passager', 'ACCEPTEE', 119.999);
    expect(d.fraisPassager).toBe(0);
  });

  test('R3 limite : ACCEPTEE, 120s -> frais 200', () => {
    const d = decisionAnnulation('passager', 'ACCEPTEE', 120);
    expect(d.fraisPassager).toBe(200);
  });

  test('R3 : ACCEPTEE, 600s -> frais 200', () => {
    const d = decisionAnnulation('passager', 'ACCEPTEE', 600);
    expect(d.fraisPassager).toBe(200);
  });

  // DEFAUT ATTENDU : le code ne gere pas l'etat ARRIVEE pour le passager
  // -> frais 300 non retournes (ANO)
  test('ANO-ANN-R4 : ARRIVEE, 0s -> frais 300', () => {
    const d = decisionAnnulation('passager', 'ARRIVEE', 0);
    expect(d.fraisPassager).toBe(300);
  });

  test('ANO-ANN-R4 : ARRIVEE, 600s -> frais 300 (le delai ne compte pas)', () => {
    const d = decisionAnnulation('passager', 'ARRIVEE', 600);
    expect(d.fraisPassager).toBe(300);
  });
});

describe('decisionAnnulation - chauffeur', () => {

  test('R5 : ACCEPTEE -> frais 0, avertissement', () => {
    const d = decisionAnnulation('chauffeur', 'ACCEPTEE', 0);
    expect(d.fraisPassager).toBe(0);
    expect(d.avertissementChauffeur).toBe(true);
  });

  test('R5 : ARRIVEE -> frais 0, avertissement', () => {
    const d = decisionAnnulation('chauffeur', 'ARRIVEE', 600);
    expect(d.fraisPassager).toBe(0);
    expect(d.avertissementChauffeur).toBe(true);
  });
});

// --- Suspension a 3 avertissements (EF-ATT annexe F6) ---
describe('doitEtreSuspendu', () => {
  test.each([
    [0, false],
    [1, false],
    [2, false],
    [3, true],  // limite : exactement 3
    [4, true],
  ])('%i avertissements -> suspendu=%s', (n, attendu) => {
    expect(doitEtreSuspendu(n)).toBe(attendu);
  });
});
