/**
 * Lot 3 - Tests unitaires : transitions d'etats d'une course (F5)
 * Risque R7
 * Oracle : table etats x actions du cahier (EF-CYC-01)
 * Tolerance : 0
 *
 * 8 etats x 6 actions = 48 couples
 * 7 couples permis (t2 a t6, t10 a t12 dans le domaine)
 * Les 41 autres doivent retourner false
 */
import { describe, expect, test } from 'vitest';
import { transitionAutorisee } from '@/domain/regles';
import type { EtatCourse } from '@/domain/modeles';

const ETATS: EtatCourse[] = [
  'DEMANDEE', 'ACCEPTEE', 'ARRIVEE', 'EN_COURS',
  'TERMINEE', 'PAIEMENT_EN_COURS', 'PAYEE', 'ANNULEE',
];

// Actions testables au niveau domaine (payer=transition vers PAIEMENT_EN_COURS)
type ActionDomaine = 'attribuer' | 'arriver' | 'demarrer' | 'terminer' | 'payer' | 'annuler';
const ACTIONS: ActionDomaine[] = ['attribuer', 'arriver', 'demarrer', 'terminer', 'payer', 'annuler'];

// Transitions permises selon le cahier
const PERMISES = new Set<string>([
  'DEMANDEE-attribuer',
  'ACCEPTEE-arriver',
  'ARRIVEE-demarrer',
  'EN_COURS-terminer',
  'TERMINEE-payer',
  'DEMANDEE-annuler',
  'ACCEPTEE-annuler',
  'ARRIVEE-annuler',
]);

// --- Transitions permises ---
describe('transitionAutorisee - transitions permises', () => {
  test.each([
    ['DEMANDEE',  'attribuer'],
    ['ACCEPTEE',  'arriver'],
    ['ARRIVEE',   'demarrer'],
    ['EN_COURS',  'terminer'],
    ['TERMINEE',  'payer'],
    ['DEMANDEE',  'annuler'],
    ['ACCEPTEE',  'annuler'],
    ['ARRIVEE',   'annuler'],
  ] as [EtatCourse, ActionDomaine][])(
    '%s + %s -> autorisee',
    (etat, action) => {
      expect(transitionAutorisee(action, etat)).toBe(true);
    }
  );
});

// --- Transitions interdites (tous les couples non permis) ---
describe('transitionAutorisee - transitions interdites (409)', () => {
  const casInterdits: [EtatCourse, ActionDomaine][] = [];
  for (const etat of ETATS) {
    for (const action of ACTIONS) {
      if (!PERMISES.has(`${etat}-${action}`)) {
        casInterdits.push([etat, action]);
      }
    }
  }

  test.each(casInterdits)('%s + %s -> interdite', (etat, action) => {
    expect(transitionAutorisee(action, etat)).toBe(false);
  });
});

// --- Etats finaux : ANNULEE et PAYEE (EF-CYC-01) ---
// ANNULEE : aucune action ne doit etre autorisee
describe('transitionAutorisee - ANNULEE est un etat final', () => {
  test.each(ACTIONS)('ANNULEE + %s -> interdite', (action) => {
    expect(transitionAutorisee(action, 'ANNULEE')).toBe(false);
  });
});

// PAYEE : aucune action de transition ne doit etre autorisee
// (la notation reste dans PAYEE, elle n'est pas dans TRANSITIONS)
describe('transitionAutorisee - PAYEE est un etat final (hors notation)', () => {
  test.each(ACTIONS)('PAYEE + %s -> interdite', (action) => {
    expect(transitionAutorisee(action, 'PAYEE')).toBe(false);
  });
});
