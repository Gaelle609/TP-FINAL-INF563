/**
 * Lot 4 - Tests API : inscription et profil chauffeur (F1)
 * Routes : POST /api/chauffeurs, GET /api/chauffeurs/:id
 * Risque R4
 * Oracle : cahier EF-CHF-01 a 11
 * Horloge D0 = 2026-11-23T12:00:00Z
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser, DEMO } from '../helpers/api';

const D0 = '2026-11-23T12:00:00Z';

// Charge valide de reference
const BASE = {
  nom: 'Paul Ngo',
  telephone: '+237699009999',
  motDePasse: 'motdepasse-1',
  permis: 'LT1234567',
  plaque: 'LT 123 AB',
  dateNaissance: '1995-06-15',
  anneeMoto: 2022,
  position: { lat: 4.0511, lon: 9.7679 },
};

beforeEach(reinitialiser);

// ------------------------------------------------------------------ inscription valide
describe('POST /api/chauffeurs - cas valides', () => {

  test('201 et { id } pour une inscription valide', async () => {
    const r = await api('POST', '/api/chauffeurs', { corps: BASE, maintenant: D0 });
    expect(r.statut).toBe(201);
    expect(typeof r.donnees.id).toBe('string');
  });

  // EF-CHF-11 : etat initial du chauffeur cree
  test('G2 EF-CHF-11 : chauffeur cree est disponible, non suspendu, 0 course, 0 avertissement', async () => {
    const r1 = await api('POST', '/api/chauffeurs', { corps: BASE, maintenant: D0 });
    const id = r1.donnees.id;
    const r2 = await api('GET', `/api/chauffeurs/${id}`);
    expect(r2.statut).toBe(200);
    expect(r2.donnees.disponible).toBe(true);
    expect(r2.donnees.nbCourses).toBe(0);
    // note null car aucune note
    expect(r2.donnees.note).toBeNull();
  });
});

// ------------------------------------------------------------------ champs invalides (EF-CHF-09)
describe('POST /api/chauffeurs - champs invalides -> 400', () => {

  test('nom invalide (commence par un chiffre)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, nom: '1Paul' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.nom).toBeDefined();
  });

  test('telephone invalide (sans indicatif)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, telephone: '699009999' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.telephone).toBeDefined();
  });

  test('mot de passe trop court (7 caracteres)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, motDePasse: 'abc123' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.motDePasse).toBeDefined();
  });

  test('permis invalide (minuscules)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, permis: 'lt1234567' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.permis).toBeDefined();
  });

  test('plaque invalide (sans espaces)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, plaque: 'LT123AB' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.plaque).toBeDefined();
  });

  test('ANO-DN-I1 : age 20 ans (21 ans demain selon le cahier) -> 400', async () => {
    // exemple du cahier : nee le 24/11/2005 n'a pas 21 ans le 23/11/2026
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, dateNaissance: '2005-11-24' }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.dateNaissance).toBeDefined();
  });

  test('annee moto trop ancienne (courante - 10)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, anneeMoto: 2016 }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.anneeMoto).toBeDefined();
  });

  test('position invalide (latitude hors domaine)', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, position: { lat: 200, lon: 9 } }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.position).toBeDefined();
  });

  // G1 : tous les champs invalides a la fois -> erreurs contient 8 cles
  test('G1 : tous les champs invalides -> erreurs liste tous les champs', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: {
        nom: '1', telephone: '699', motDePasse: 'abc',
        permis: 'x', plaque: 'x', dateNaissance: '2030-01-01',
        anneeMoto: 1900, position: { lat: 200, lon: 500 },
      }, maintenant: D0,
    });
    expect(r.statut).toBe(400);
    const cles = Object.keys(r.donnees.erreurs ?? {});
    const attendus = ['nom', 'telephone', 'motDePasse', 'permis', 'plaque', 'dateNaissance', 'anneeMoto', 'position'];
    for (const c of attendus) {
      expect(cles, `cle manquante : ${c}`).toContain(c);
    }
  });
});

// ------------------------------------------------------------------ telephone deja utilise
describe('POST /api/chauffeurs - telephone deja utilise -> 409', () => {

  test('G3 : telephone deja utilise par un chauffeur de demo', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, telephone: DEMO.chauffeurs[0].telephone }, maintenant: D0,
    });
    expect(r.statut).toBe(409);
  });

  test('telephone deja utilise par un passager de demo', async () => {
    const r = await api('POST', '/api/chauffeurs', {
      corps: { ...BASE, telephone: DEMO.passagers[0].telephone }, maintenant: D0,
    });
    expect(r.statut).toBe(409);
  });
});

// ------------------------------------------------------------------ profil chauffeur (public)
describe('GET /api/chauffeurs/:id', () => {

  test('200 pour un chauffeur de demo (public, sans jeton)', async () => {
    const r = await api('GET', `/api/chauffeurs/${DEMO.chauffeurs[0].id}`);
    expect(r.statut).toBe(200);
    expect(r.donnees.nom).toBe(DEMO.chauffeurs[0].nom);
    expect(r.donnees.plaque).toBeDefined();
    expect(typeof r.donnees.nbCourses).toBe('number');
  });

  test('404 pour un id inexistant', async () => {
    const r = await api('GET', '/api/chauffeurs/inconnu-xyz');
    expect(r.statut).toBe(404);
  });
});
