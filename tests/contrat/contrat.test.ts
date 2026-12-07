/**
 * Lot 4, etape C - Test de contrat Pact.
 * Le consommateur (une future application mobile) decrit ce qu'il attend
 * de l'API. On fixe les TYPES (integer, boolean, string), pas les valeurs.
 * Le test produit un fichier de contrat JSON dans pacts/.
 *
 * Commande : npx vitest run --config vitest.contrat.config.ts
 *
 * Si le paquet Pact ou son binaire natif manque (evaluation), chaque test
 * se saute proprement via ctx.skip() : pas de faux positif.
 *
 * Deux interactions :
 *   1. POST /api/estimations : 200, distanceM et montant entiers,
 *      detail { tranches, minutesAttente entiers, nuit booleen }
 *   2. GET /api/courses/:id (given : une course payee et notee existe) :
 *      200, champs dont une app mobile a besoin (types seulement)
 */
import { beforeAll, describe, expect, test, type TestContext } from 'vitest';

const fournisseur = 'bendskin-api';
const consommateur = 'app-mobile';

// Remplis par beforeAll si Pact est disponible
let pact: any = null;
let integer: (...args: any[]) => any = (v) => v;
let boolean_m: (...args: any[]) => any = (v) => v;
let string_m: (...args: any[]) => any = (v) => v;
let like: (...args: any[]) => any = (v) => v;

// Un client mobile minimal (ce que ferait la future app)
async function clientEstimation(url: string, corps: unknown) {
  const rep = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(corps),
  });
  return { statut: rep.status, donnees: await rep.json() };
}

async function clientCourse(url: string) {
  const rep = await fetch(url);
  return { statut: rep.status, donnees: await rep.json() };
}

// Garde : saute le test si Pact est absent (evite les faux positifs)
async function dispo(ctx: TestContext) {
  if (!pact) await ctx.skip();
}

beforeAll(async () => {
  try {
    const mod = await import('@pact-foundation/pact');
    const { PactV3, MatchersV3 } = mod;
    integer = MatchersV3.integer.bind(MatchersV3);
    boolean_m = MatchersV3.boolean.bind(MatchersV3);
    string_m = MatchersV3.string.bind(MatchersV3);
    like = MatchersV3.like.bind(MatchersV3);
    pact = new PactV3({ consumer: consommateur, provider: fournisseur });
  } catch {
    pact = null; // les tests se skipperont eux-memes
  }
});

describe('contrat app-mobile <-> bendskin-api', () => {

  test('POST /api/estimations : la reponse respecte le contrat', async (ctx) => {
    await dispo(ctx);
    await pact
      .given('aucune precondition')
      .uponReceiving('une demande d\'estimation de course')
      .withRequest({
        method: 'POST',
        path: '/api/estimations',
        headers: { 'content-type': 'application/json' },
        body: {
          depart: { lat: 4.0511, lon: 9.7679 },
          arrivee: { lat: 4.0612, lon: 9.7861 },
        },
      })
      .willRespondWith({
        status: 200,
        headers: { 'content-type': 'application/json' },
        // types seulement (EF-TAR-09) : un entier, pas un flottant, pas du texte
        body: {
          distanceM: integer(2600),
          montant: integer(600),
          detail: {
            tranches: integer(4),
            minutesAttente: integer(0),
            nuit: boolean_m(false),
          },
        },
      })
      .executeTest(async (serveurMocke: { url: string }) => {
        const r = await clientEstimation(`${serveurMocke.url}/api/estimations`, {
          depart: { lat: 4.0511, lon: 9.7679 },
          arrivee: { lat: 4.0612, lon: 9.7861 },
        });

        // l'app mobile verifie ce qu'elle a recu
        expect(r.statut).toBe(200);
        expect(Number.isInteger(r.donnees.distanceM)).toBe(true);
        expect(Number.isInteger(r.donnees.montant)).toBe(true);
        expect(r.donnees.montant % 25).toBe(0); // FCFA multiple de 25
        expect(Number.isInteger(r.donnees.detail.tranches)).toBe(true);
        expect(Number.isInteger(r.donnees.detail.minutesAttente)).toBe(true);
        expect(typeof r.donnees.detail.nuit).toBe('boolean');
      });
  });

  test('GET /api/courses/:id : la reponse respecte le contrat', async (ctx) => {
    await dispo(ctx);
    await pact
      .given('une course payee et notee existe')
      .uponReceiving('une demande de lecture de course')
      .withRequest({
        method: 'GET',
        path: '/api/courses/crs-123',
      })
      .willRespondWith({
        status: 200,
        headers: { 'content-type': 'application/json' },
        // champs utiles a une app mobile : identifiants, etat, trajet, montant
        body: {
          id: string_m('crs-123'),
          etat: string_m('PAYEE'),
          passagerNom: string_m('Aicha Mbarga'),
          chauffeurNom: string_m('Paul Ngo'),
          depart: like({ lat: 4.0511, lon: 9.7679 }),
          arrivee: like({ lat: 4.0612, lon: 9.7861 }),
          distanceM: integer(2600),
          montant: integer(600),
          commission: integer(90),
          note: integer(5),
        },
      })
      .executeTest(async (serveurMocke: { url: string }) => {
        const r = await clientCourse(`${serveurMocke.url}/api/courses/crs-123`);

        // l'app mobile verifie ce qu'elle a recu
        expect(r.statut).toBe(200);
        expect(typeof r.donnees.id).toBe('string');
        expect(typeof r.donnees.etat).toBe('string');
        expect(typeof r.donnees.passagerNom).toBe('string');
        expect(typeof r.donnees.chauffeurNom).toBe('string');
        expect(typeof r.donnees.depart.lat).toBe('number');
        expect(typeof r.donnees.arrivee.lat).toBe('number');
        expect(Number.isInteger(r.donnees.montant)).toBe(true);
        expect(Number.isInteger(r.donnees.distanceM)).toBe(true);
        expect(typeof r.donnees.note).toBe('number');
      });
  });
});
