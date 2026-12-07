/**
 * Lot 4, etape B - Parcours complet contre le VRAI serveur avec MongoDB.
 * Preconditions (a lancer avant le test) :
 *   1. docker compose up -d (ou docker start mongo-bendskin)
 *   2. .env.local : MONGODB_URI=mongodb://localhost:27017 et TEST_MODE=1
 *   3. npm run dev
 * Commande : npx vitest run --config vitest.integration.config.ts
 *
 * Si le serveur est absent (evaluation sans environnement), chaque test
 * se saute proprement via ctx.skip() : pas de faux positif.
 *
 * Oracle : cahier des charges.
 *   Estimation : 2600 m bruts x 1,25 (detour) = 3250 m -> 675 FCFA
 *   Fin de course : trace de 2600 m SANS detour -> 600 FCFA, commission 90
 */
import { beforeAll, describe, expect, test, type TestContext } from 'vitest';

const BASE = 'http://localhost:3000';
const D0 = '2026-11-23T12:00:00Z'; // 13h00 a Douala (jour)

// Positions : depart = position de chf-1 (chauffeur de demo eligible)
const DEPART = { lat: 4.0511, lon: 9.7679 };
// arrivee a exactement 2600 m le long du meridien -> trace 2600 m -> 600 FCFA
const ARRIVEE = { lat: 4.0511 + 0.023383, lon: 9.7679 };
const TRACE = [DEPART, ARRIVEE];

let jetonPassager = '';
let jetonChauffeur = '';
let idCourse = '';
let idChauffeur = '';
let serveurActif = false;

// Petit client HTTP
async function req(methode: string, url: string, corps?: unknown, jeton?: string, maintenant = D0) {
  const entetes: Record<string, string> = { 'content-type': 'application/json' };
  if (jeton) entetes.authorization = `Bearer ${jeton}`;
  entetes['x-test-now'] = maintenant;
  const rep = await fetch(`${BASE}${url}`, {
    method: methode, headers: entetes,
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const texte = await rep.text();
  return { statut: rep.status, donnees: texte ? JSON.parse(texte) : null };
}

// Garde : saute le test si le serveur est absent (evite les faux positifs)
async function dispo(ctx: TestContext) {
  if (!serveurActif) await ctx.skip();
}

beforeAll(async () => {
  try {
    const r = await req('POST', '/api/estimations', { depart: DEPART, arrivee: ARRIVEE });
    serveurActif = r.statut === 200;
  } catch {
    serveurActif = false;
  }
  if (!serveurActif) return;
  await req('POST', '/api/test/reset');
  await req('POST', '/api/test/passerelle', { mode: 'ok', latenceMs: 0 });
});

describe('parcours complet avec MongoDB', () => {

  test('etape 1 : inscription d\'un chauffeur (201)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', '/api/chauffeurs', {
      nom: 'Test Integration', telephone: '+237699777777', motDePasse: 'motdepasse-1',
      permis: 'LT7654321', plaque: 'LT 777 ZZ', dateNaissance: '1990-01-01',
      anneeMoto: 2023, position: { lat: 4.1000, lon: 9.8000 },
    });
    expect(r.statut).toBe(201);
    expect(typeof r.donnees.id).toBe('string');
    idChauffeur = r.donnees.id;
  });

  test('etape 2 : inscription d\'un passager (201)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', '/api/auth/inscription', {
      nom: 'Passager Integration', telephone: '+237677777777', motDePasse: 'motdepasse-1',
    });
    expect(r.statut).toBe(201);
  });

  test('etape 3 : connexion passager (200, token)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', '/api/auth/connexion', {
      telephone: '+237677777777', motDePasse: 'motdepasse-1',
    });
    expect(r.statut).toBe(200);
    expect(typeof r.donnees.token).toBe('string');
    expect(r.donnees.role).toBe('passager');
    jetonPassager = r.donnees.token;
  });

  test('etape 4 : estimation (200, distance 3250 m avec detour x1,25, 675 FCFA)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', '/api/estimations', { depart: DEPART, arrivee: ARRIVEE });
    expect(r.statut).toBe(200);
    // distance brute 2600 m, estimation = round(2600 x 1,25) = 3250 m
    expect(r.donnees.distanceM).toBe(3250);
    // 5 tranches -> 300 + 375 = 675 FCFA
    expect(r.donnees.montant).toBe(675);
  });

  test('etape 5 : creation de la course (201, DEMANDEE)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', '/api/courses', { depart: DEPART, arrivee: ARRIVEE }, jetonPassager);
    expect(r.statut).toBe(201);
    expect(r.donnees.etat).toBe('DEMANDEE');
    idCourse = r.donnees.id;
  });

  test('etape 6 : attribution (200, ACCEPTEE, un chauffeur de demo)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/attribuer`, undefined, jetonPassager);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('ACCEPTEE');
    expect(r.donnees.chauffeurId).toBeTruthy();
    expect(r.donnees.accepteeLe).toBeTruthy();
    idChauffeur = r.donnees.chauffeurId;
    // connexion du chauffeur assigne (chf-N : telephone +23769900000N)
    const rc = await req('POST', '/api/auth/connexion', {
      telephone: `+23769900000${idChauffeur.slice(-1)}`, motDePasse: 'motdepasse-demo',
    });
    expect(rc.statut).toBe(200);
    jetonChauffeur = rc.donnees.token;
  });

  test('etape 7 : arrivee (200, ARRIVEE)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/arriver`, undefined, jetonChauffeur);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('ARRIVEE');
  });

  test('etape 8 : demarrage (200, EN_COURS)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/demarrer`, undefined, jetonChauffeur);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('EN_COURS');
  });

  test('etape 9 : fin avec trace GPS (200, TERMINEE, 2600 m, 600 FCFA)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/terminer`, { trace: TRACE, attenteSec: 0 }, jetonChauffeur);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('TERMINEE');
    expect(r.donnees.distanceM).toBe(2600);
    expect(r.donnees.montant).toBe(600);
  });

  test('etape 10 : paiement MTN (200, PAYEE, commission 90)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/payer`, { operateur: 'MTN' }, jetonPassager);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('PAYEE');
    expect(r.donnees.commission).toBe(90); // 15 % de 600
    expect(r.donnees.dernierPaiement).toBe('OK');
    // effet de bord : un debit dans la passerelle
    const p = await req('GET', '/api/test/passerelle');
    expect(p.donnees.debits.length).toBe(1);
    expect(p.donnees.debits[0].montant).toBe(600);
  });

  test('etape 11 : notation (200, note 5)', async (ctx) => {
    await dispo(ctx);
    const r = await req('POST', `/api/courses/${idCourse}/noter`, {
      note: 5, commentaire: 'Parcours integration OK',
    }, jetonPassager);
    expect(r.statut).toBe(200);
    expect(r.donnees.note).toBe(5);
  });

  test('etape 12 : lecture du profil du chauffeur (note prise en compte)', async (ctx) => {
    await dispo(ctx);
    const r = await req('GET', `/api/chauffeurs/${idChauffeur}`);
    expect(r.statut).toBe(200);
    const commentaires = r.donnees.commentaires ?? [];
    expect(commentaires.some((c: { commentaire: string }) => c.commentaire === 'Parcours integration OK')).toBe(true);
  });

  test('etape 13 : la course est toujours en base apres relecture (GET)', async (ctx) => {
    await dispo(ctx);
    const r = await req('GET', `/api/courses/${idCourse}`, undefined, jetonPassager);
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('PAYEE');
    expect(r.donnees.note).toBe(5);
  });
});
