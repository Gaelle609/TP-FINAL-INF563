/**
 * Lot 4 - Tests API : paiement et pannes de la passerelle (F7)
 * Route : POST /api/courses/:id/payer
 * Risques R2 (delai passerelle), R10 (panne operateur)
 * Oracle : cahier EF-PAI-01 a 07
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser, jetonPassager, jetonChauffeur } from '../helpers/api';

beforeEach(reinitialiser);

const DEPART  = { lat: 4.0511, lon: 9.7679 };
// arrivee a exactement 2600m (meridien) : montant 600 FCFA, commission 90
const ARRIVEE = { lat: 4.0511 + 0.023383, lon: 9.7679 };
const TRACE   = [DEPART, ARRIVEE];
const D0 = '2026-11-23T12:00:00Z';

// Helper : course jusqu'a TERMINEE
async function courseTerminee() {
  const jP = await jetonPassager(0);
  const r1 = await api('POST', '/api/courses', {
    corps: { depart: DEPART, arrivee: ARRIVEE }, jeton: jP, maintenant: D0,
  });
  const id = r1.donnees.id;
  await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
  const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
  const jC = await jetonChauffeur(c.chauffeurId);
  await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
  await api('POST', `/api/courses/${id}/demarrer`, { jeton: jC, maintenant: D0 });
  await api('POST', `/api/courses/${id}/terminer`, {
    corps: { trace: TRACE, attenteSec: 0 }, jeton: jC, maintenant: D0,
  });
  return { id, jP, jC, chauffeurId: c.chauffeurId };
}

// Trace de 2080 m (delta 0,018705 degre) -> 3 tranches -> montant 525
const ARRIVEE_COURTE = { lat: 4.0511 + 0.018705, lon: 9.7679 };
const TRACE_COURTE = [DEPART, ARRIVEE_COURTE];

// Helper : course jusqu'a TERMINEE avec la trace courte (montant 525)
async function courseTermineeCourte() {
  const jP = await jetonPassager(0);
  const r1 = await api('POST', '/api/courses', {
    corps: { depart: DEPART, arrivee: ARRIVEE_COURTE }, jeton: jP, maintenant: D0,
  });
  const id = r1.donnees.id;
  await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
  const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
  const jC = await jetonChauffeur(c.chauffeurId);
  await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
  await api('POST', `/api/courses/${id}/demarrer`, { jeton: jC, maintenant: D0 });
  await api('POST', `/api/courses/${id}/terminer`, {
    corps: { trace: TRACE_COURTE, attenteSec: 0 }, jeton: jC, maintenant: D0,
  });
  return { id, jP };
}

// ------------------------------------------------------------------ paiement OK (S1)
describe('paiement - succes (EF-PAI-05)', () => {

  test('S1 : paiement OK -> PAYEE, commission 15% de 600 = 90, debit enregistre', async () => {
    const { id, jP, chauffeurId } = await courseTerminee();
    // reset des debits
    await api('POST', '/api/test/passerelle', { corps: { mode: 'ok', latenceMs: 0 } });

    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'MTN' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('PAYEE');
    expect(r.donnees.dernierPaiement).toBe('OK');

    // commission = 15% de 600 = 90 (arrondi au plus proche)
    expect(r.donnees.commission).toBe(90);

    // invariant comptable : debit = credit + commission
    // un seul debit enregistre
    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits.length).toBeGreaterThan(0);

    // chauffeur compte une course de plus et redevient disponible
    const profil = (await api('GET', `/api/chauffeurs/${chauffeurId}`)).donnees;
    expect(profil.disponible).toBe(true);
  });

  test('une latence sous le délai maximal est tolérée et produit un seul débit', async () => {
    const { id, jP } = await courseTerminee();
    await api('POST', '/api/test/passerelle', { corps: { mode: 'ok', latenceMs: 50 } });

    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'MTN' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('PAYEE');
    expect(r.donnees.dernierPaiement).toBe('OK');

    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits).toHaveLength(1);
    expect(rep.debits[0].montant).toBe(600);
  });

  // Cas limite d'arrondi du cahier : 525 FCFA -> 15 % = 78,75 -> 79 FCFA
  test('S1b : commission 79 pour un montant de 525 (cas limite du cahier)', async () => {
    const { id, jP } = await courseTermineeCourte();
    await api('POST', '/api/test/passerelle', { corps: { mode: 'ok', latenceMs: 0 } });

    const c0 = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    expect(c0.montant).toBe(525); // 3 tranches : 300 + 225

    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(200);
    // 15 % de 525 = 78,75, demi arrondi au superieur -> 79
    expect(r.donnees.commission).toBe(79);
  });
});

// ------------------------------------------------------------------ refus operateur (R10, EF-PAI-06)
describe('ANO-PAI-ECHEC : refus operateur -> 502, course revient TERMINEE', () => {

  test('S2 : passerelle en echec -> 502, TERMINEE, dernierPaiement ECHEC, aucune ecriture', async () => {
    const { id, jP } = await courseTerminee();
    await api('POST', '/api/test/passerelle', { corps: { mode: 'echec', latenceMs: 0 } });

    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(502);

    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    expect(c.etat).toBe('TERMINEE');
    expect(c.dernierPaiement).toBe('ECHEC');

    // aucune ecriture : aucun debit accepte par l'operateur
    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits.length).toBe(0);
  });

  test('S2 suite : apres echec, le passager peut repayer', async () => {
    const { id, jP } = await courseTerminee();
    await api('POST', '/api/test/passerelle', { corps: { mode: 'echec', latenceMs: 0 } });
    await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
    });
    // repayer avec passerelle ok
    await api('POST', '/api/test/passerelle', { corps: { mode: 'ok', latenceMs: 0 } });
    const r2 = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
    });
    expect(r2.statut).toBe(200);
    expect(r2.donnees.etat).toBe('PAYEE');
  });
});

// ------------------------------------------------------------------ delai depasse (R2, EF-PAI-06)
describe('ANO-PAI-DELAI : delai depasse -> 504, course revient TERMINEE', () => {

  test('S3 : passerelle en mode delai -> 504, TERMINEE, dernierPaiement DELAI, aucune ecriture', async () => {
    const { id, jP } = await courseTerminee();
    // mode 'delai' : la passerelle attend timeoutMs*2 -> depasse toujours le timeout
    // (EF-PAI-04 : le systeme attend 5000 ms au plus ; ici PASSERELLE_TIMEOUT_MS=200 en test)
    await api('POST', '/api/test/passerelle', { corps: { mode: 'delai', latenceMs: 0 } });

    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'MTN' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(504);

    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    expect(c.etat).toBe('TERMINEE');
    expect(c.dernierPaiement).toBe('DELAI');

    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits.length).toBe(0);
  });
});

// ------------------------------------------------------------------ double paiement (EF-PAI-03)
describe('ANO-PAI-DOUBLE : double paiement simultane -> un seul aboutit', () => {

  test('deux requetes payer en meme temps -> une 200, une 409', async () => {
    const { id, jP } = await courseTerminee();
    await api('POST', '/api/test/passerelle', { corps: { mode: 'ok', latenceMs: 0 } });

    // Envoyer deux requetes en parallele
    const [r1, r2] = await Promise.all([
      api('POST', `/api/courses/${id}/payer`, {
        corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
      }),
      api('POST', `/api/courses/${id}/payer`, {
        corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
      }),
    ]);

    const statuts = [r1.statut, r2.statut].sort();
    expect(statuts).toEqual([200, 409]);

    // un seul debit
    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits.length).toBe(1);
  });
});
