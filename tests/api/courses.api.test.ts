/**
 * Lot 4 - Tests API : cycle de vie d'une course (F5)
 * Routes : POST /api/courses, GET /api/courses/:id,
 *          POST /api/courses/:id/{attribuer|arriver|demarrer|terminer|annuler|noter}
 * Risques R7 (cycle de vie), R6 (attribution)
 * Oracle : cahier F5, EF-CYC-01, EF-ATT-01 a 04
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser, jetonPassager, jetonChauffeur, jetonAdmin, DEMO } from '../helpers/api';

beforeEach(reinitialiser);

const DEPART  = { lat: 4.0511, lon: 9.7679 }; // position de chf-1 (eligible)
// arrivee a exactement 2600m (meridien) : trace = 2600m -> 4 tranches -> 600 FCFA
const ARRIVEE = { lat: 4.0511 + 0.023383, lon: 9.7679 };
const D0 = '2026-11-23T12:00:00Z';
// Trace GPS valide (au moins 2 points), longueur exacte 2600m le long du meridien
const TRACE = [DEPART, ARRIVEE];

// Helper : cree une course et retourne son id
async function creerCourse(jeton: string) {
  const r = await api('POST', '/api/courses', {
    corps: { depart: DEPART, arrivee: ARRIVEE },
    jeton, maintenant: D0,
  });
  return r.donnees.id as string;
}

// Helper : parcours jusqu'a l'etat voulu
async function courseEnEtat(etat: 'DEMANDEE' | 'ACCEPTEE' | 'ARRIVEE' | 'EN_COURS' | 'TERMINEE') {
  const jP = await jetonPassager(0);
  const id = await creerCourse(jP);
  if (etat === 'DEMANDEE') return { id, jP };
  await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
  const course = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
  const jC = await jetonChauffeur(course.chauffeurId);
  if (etat === 'ACCEPTEE') return { id, jP, jC };
  await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
  if (etat === 'ARRIVEE') return { id, jP, jC };
  await api('POST', `/api/courses/${id}/demarrer`, { jeton: jC, maintenant: D0 });
  if (etat === 'EN_COURS') return { id, jP, jC };
  await api('POST', `/api/courses/${id}/terminer`, {
    corps: { trace: TRACE, attenteSec: 0 }, jeton: jC, maintenant: D0,
  });
  return { id, jP, jC };
}

// ------------------------------------------------------------------ creation
describe('POST /api/courses', () => {
  test('201 avec jeton passager', async () => {
    const jP = await jetonPassager(0);
    const r = await api('POST', '/api/courses', {
      corps: { depart: DEPART, arrivee: ARRIVEE }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(201);
    expect(r.donnees.etat).toBe('DEMANDEE');
  });

  test('401 sans jeton', async () => {
    const r = await api('POST', '/api/courses', {
      corps: { depart: DEPART, arrivee: ARRIVEE },
    });
    expect(r.statut).toBe(401);
  });

  test('403 si chauffeur tente de creer une course', async () => {
    const jC = await jetonChauffeur(DEMO.chauffeurs[0].id);
    const r = await api('POST', '/api/courses', {
      corps: { depart: DEPART, arrivee: ARRIVEE }, jeton: jC,
    });
    expect(r.statut).toBe(403);
  });

  test('403 si admin tente de creer une course', async () => {
    const jA = await jetonAdmin();
    const r = await api('POST', '/api/courses', {
      corps: { depart: DEPART, arrivee: ARRIVEE }, jeton: jA,
    });
    expect(r.statut).toBe(403);
  });
});

// ------------------------------------------------------------------ lecture
describe('GET /api/courses/:id', () => {
  test('200 pour le passager de la course', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('GET', `/api/courses/${id}`, { jeton: jP });
    expect(r.statut).toBe(200);
    expect(r.donnees.id).toBe(id);
  });

  test('404 pour un id inexistant', async () => {
    const jP = await jetonPassager(0);
    const r = await api('GET', '/api/courses/inexistant-xyz', { jeton: jP });
    expect(r.statut).toBe(404);
  });

  test('ANO-SEC-01 : autre passager peut lire la course (devrait etre 403)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const jP2 = await jetonPassager(1);
    const r = await api('GET', `/api/courses/${id}`, { jeton: jP2 });
    expect(r.statut).toBe(403);
  });

  test('200 pour l\'administrateur (EF-CYC-02)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const jA = await jetonAdmin();
    const r = await api('GET', `/api/courses/${id}`, { jeton: jA });
    expect(r.statut).toBe(200);
  });
});

// ------------------------------------------------------------------ attribution (SEL)
describe('POST /api/courses/:id/attribuer', () => {
  test('SEL-4 : attribution reussie -> ACCEPTEE, chauffeur indisponible, date enregistree', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('ACCEPTEE');
    expect(r.donnees.chauffeurId).not.toBeNull();
    expect(r.donnees.accepteeLe).not.toBeNull();
  });

  test('ANO-ATT-01 : aucun chauffeur eligible -> 409, course reste DEMANDEE', async () => {
    const jP = await jetonPassager(0);
    // depart loin de tous les chauffeurs de demo
    const r1 = await api('POST', '/api/courses', {
      corps: { depart: { lat: 0, lon: 0 }, arrivee: { lat: 0.01, lon: 0 } },
      jeton: jP, maintenant: D0,
    });
    const id = r1.donnees.id;
    const r2 = await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    expect(r2.statut).toBe(409);
    const r3 = await api('GET', `/api/courses/${id}`, { jeton: jP });
    expect(r3.donnees.etat).toBe('DEMANDEE');
  });

  test('SEL-6 : 403 si autre passager tente d\'attribuer', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const jP2 = await jetonPassager(1);
    const r = await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP2, maintenant: D0 });
    expect(r.statut).toBe(403);
  });

  test('401 sans jeton', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/attribuer`, {});
    expect(r.statut).toBe(401);
  });
});

// ------------------------------------------------------------------ transitions interdites (409)
// Regle : on utilise l'acteur AUTORISE pour l'action (sinon on obtient 403, pas 409)
// Le passager est autorise pour : attribuer, payer, noter, annuler
// Le chauffeur est autorise pour : arriver, demarrer, terminer
describe('transitions interdites -> 409', () => {

  test('payer sur DEMANDEE -> 409 (acteur passager)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(409);
  });

  test('noter sur DEMANDEE -> 409 (acteur passager)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/noter`, {
      corps: { note: 4 }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(409);
  });

  test('attribuer sur ACCEPTEE -> 409 (acteur passager)', async () => {
    const { id, jP } = await courseEnEtat('ACCEPTEE');
    const r = await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    expect(r.statut).toBe(409);
  });

  test('arriver sur ARRIVEE -> 409 (acteur chauffeur)', async () => {
    const { id, jC } = await courseEnEtat('ARRIVEE');
    const r = await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
    expect(r.statut).toBe(409);
  });

  test('terminer sur ACCEPTEE -> 409 (acteur chauffeur)', async () => {
    const { id, jC } = await courseEnEtat('ACCEPTEE');
    const r = await api('POST', `/api/courses/${id}/terminer`, {
      corps: { trace: TRACE, attenteSec: 0 }, jeton: jC, maintenant: D0,
    });
    expect(r.statut).toBe(409);
  });

  test('annuler sur EN_COURS -> 409 (acteur passager)', async () => {
    const { id, jP } = await courseEnEtat('EN_COURS');
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    expect(r.statut).toBe(409);
  });
});

// ------------------------------------------------------------------ sequences completes (S1-S8)
describe('sequences - parcours complets', () => {

  test('S1 : parcours nominal DEMANDEE -> PAYEE -> noter (commission 90 pour 600)', async () => {
    const { id, jP, jC } = await courseEnEtat('TERMINEE');
    // paiement
    const rPay = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP!, maintenant: D0,
    });
    expect(rPay.statut).toBe(200);
    const rPayee = await api('GET', `/api/courses/${id}`, { jeton: jP });
    expect(rPayee.donnees.etat).toBe('PAYEE');
    expect(rPayee.donnees.dernierPaiement).toBe('OK');
    // ANO : commission = 15% de 600 = 90, le code retourne 79 (formule fausse)
    expect(rPayee.donnees.commission).toBe(90);
    // notation
    const rNote = await api('POST', `/api/courses/${id}/noter`, {
      corps: { note: 5, commentaire: 'Tres bon service' }, jeton: jP!, maintenant: D0,
    });
    expect(rNote.statut).toBe(200);
    expect(rNote.donnees.note).toBe(5);
  });

  test('S4 : creer puis annuler -> ANNULEE, frais 0', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('ANNULEE');
    expect(r.donnees.fraisAnnulation).toBe(0);
  });

  test('S7 : noter deux fois -> 409 au deuxieme', async () => {
    const { id, jP } = await courseEnEtat('TERMINEE');
    await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'ORANGE' }, jeton: jP!, maintenant: D0,
    });
    await api('POST', `/api/courses/${id}/noter`, {
      corps: { note: 4 }, jeton: jP!, maintenant: D0,
    });
    const r2 = await api('POST', `/api/courses/${id}/noter`, {
      corps: { note: 5 }, jeton: jP!, maintenant: D0,
    });
    expect(r2.statut).toBe(409);
  });

  test('S8 : course annulee ne peut plus demarrer (acteur autorise)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    const jC = await jetonChauffeur(c.chauffeurId);
    // chauffeur assigne arrive, puis le passager annule
    await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
    await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    // le chauffeur assigne (acteur autorise) tente de demarrer -> 409 car etat ANNULEE
    const r = await api('POST', `/api/courses/${id}/demarrer`, { jeton: jC, maintenant: D0 });
    expect(r.statut).toBe(409);
  });
});

// ------------------------------------------------------------------ annulation (ANN)
describe('annulation - frais et effets (F6)', () => {

  test('ANN-1 : passager annule DEMANDEE -> frais 0', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    expect(r.statut).toBe(200);
    expect(r.donnees.fraisAnnulation).toBe(0);
  });

  test('ANN-2 : passager annule ACCEPTEE a 0s -> frais 0', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    expect(r.donnees.fraisAnnulation).toBe(0);
  });

  test('ANN-5 : passager annule ACCEPTEE a 120s -> frais 200', async () => {
    const T0 = '2026-11-23T10:00:00Z';
    const T120 = '2026-11-23T10:02:00Z';
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: T0 });
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: T120 });
    expect(r.donnees.fraisAnnulation).toBe(200);
  });

  test('ANO-ANN-R4 : passager annule ARRIVEE -> frais 300', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    const jC = await jetonChauffeur(c.chauffeurId);
    await api('POST', `/api/courses/${id}/arriver`, { jeton: jC, maintenant: D0 });
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    expect(r.donnees.fraisAnnulation).toBe(300);
  });

  test('ANN-9 : chauffeur annule ACCEPTEE -> avertissement +1', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    const jC = await jetonChauffeur(c.chauffeurId);
    const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jC, maintenant: D0 });
    expect(r.statut).toBe(200);
    expect(r.donnees.etat).toBe('ANNULEE');
  });

  // ANN-15 : pas de debit automatique apres annulation
  test('ANN-15 : aucun debit apres annulation', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    await api('POST', `/api/courses/${id}/annuler`, { jeton: jP, maintenant: D0 });
    const rep = (await api('GET', '/api/test/passerelle')).donnees;
    expect(rep.debits.length).toBe(0);
  });

  // GAR-2 : operateur invalide -> 400
  test('GAR-2 : payer avec operateur invalide -> 400', async () => {
    const { id, jP } = await courseEnEtat('TERMINEE');
    const r = await api('POST', `/api/courses/${id}/payer`, {
      corps: { operateur: 'AIRTEL' }, jeton: jP!, maintenant: D0,
    });
    expect(r.statut).toBe(400);
  });

  // GAR-1 : terminer avec une trace de moins de 2 points
  // le cahier ne donne pas le code exact -> classe 4xx, etat EN_COURS inchange
  test('GAR-1 : terminer avec trace de 0 ou 1 point -> 4xx, course reste EN_COURS', async () => {
    const { id, jP, jC } = await courseEnEtat('EN_COURS');
    for (const trace of [[], [DEPART]]) {
      const r = await api('POST', `/api/courses/${id}/terminer`, {
        corps: { trace, attenteSec: 0 }, jeton: jC!, maintenant: D0,
      });
      expect(r.statut).toBeGreaterThanOrEqual(400);
      expect(r.statut).toBeLessThan(500);
    }
    const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
    expect(c.etat).toBe('EN_COURS');
  });
});

// ------------------------------------------------------------------ ANN-11 : 3e annulation chauffeur -> suspension
describe('ANN-11 : trois annulations du meme chauffeur -> suspendu', () => {

  test('apres la 3e annulation le chauffeur n\'est plus disponible (suspendu)', async () => {
    const jP = await jetonPassager(0);
    // 3 courses attribuees au chauffeur le plus proche (chf-1, a 0 m du depart)
    let chauffeurId = '';
    for (let i = 0; i < 3; i++) {
      const id = await creerCourse(jP);
      await api('POST', `/api/courses/${id}/attribuer`, { jeton: jP, maintenant: D0 });
      const c = (await api('GET', `/api/courses/${id}`, { jeton: jP })).donnees;
      chauffeurId = c.chauffeurId;
      const jC = await jetonChauffeur(chauffeurId);
      const r = await api('POST', `/api/courses/${id}/annuler`, { jeton: jC, maintenant: D0 });
      expect(r.statut).toBe(200);
      // apres les annulations 1 et 2 : redevient disponible (R5)
      // apres la 3e : suspendu (3 avertissements)
      const profil = (await api('GET', `/api/chauffeurs/${chauffeurId}`)).donnees;
      if (i < 2) {
        expect(profil.disponible, `annulation ${i + 1} : devrait redevenir disponible`).toBe(true);
      } else {
        expect(profil.disponible, '3e annulation : devrait etre suspendu').toBe(false);
      }
    }
  });
});

// ------------------------------------------------------------------ R3 : donnees de course invalides
describe('R3 : POST /api/courses avec donnees clairement invalides -> 400', () => {

  test('400 si depart est du texte', async () => {
    const jP = await jetonPassager(0);
    const r = await api('POST', '/api/courses', {
      corps: { depart: 'abc', arrivee: ARRIVEE }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(400);
  });

  test('400 si depart est absent', async () => {
    const jP = await jetonPassager(0);
    const r = await api('POST', '/api/courses', {
      corps: { arrivee: ARRIVEE }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(400);
  });

  test('400 si arrivee est null', async () => {
    const jP = await jetonPassager(0);
    const r = await api('POST', '/api/courses', {
      corps: { depart: DEPART, arrivee: null }, jeton: jP, maintenant: D0,
    });
    expect(r.statut).toBe(400);
  });
});

// ------------------------------------------------------------------ 403 chauffeur non assigne
describe('403 pour un chauffeur non assigne sur arriver, demarrer, terminer', () => {

  test('chauffeur non assigne ne peut pas agir sur la course (403)', async () => {
    // course ACCEPTEE attribuee a chf-1 (le plus proche) ; chf-2 n'est jamais choisi
    const { id, jP } = await courseEnEtat('ACCEPTEE');
    const jNonAssigne = await jetonChauffeur(DEMO.chauffeurs[1].id); // chf-2

    const rArriver = await api('POST', `/api/courses/${id}/arriver`, {
      jeton: jNonAssigne, maintenant: D0,
    });
    expect(rArriver.statut).toBe(403);

    const rDemarrer = await api('POST', `/api/courses/${id}/demarrer`, {
      jeton: jNonAssigne, maintenant: D0,
    });
    expect(rDemarrer.statut).toBe(403);

    const rTerminer = await api('POST', `/api/courses/${id}/terminer`, {
      corps: { trace: TRACE, attenteSec: 0 }, jeton: jNonAssigne, maintenant: D0,
    });
    expect(rTerminer.statut).toBe(403);
  });
});

describe('LOT 8 - Sécurité : accès en lecture aux courses', () => {
  test('ANO-SEC-02 : chauffeur non affecté peut lire une course (devrait être 403)', async () => {
    const jP = await jetonPassager(0);
    const id = await creerCourse(jP);
    const jC = await jetonChauffeur(DEMO.chauffeurs[1].id);

    const r = await api('GET', `/api/courses/${id}`, { jeton: jC });

    expect(r.statut).toBe(403);
  });
});

describe('LOT 8 - Sécurité : jetons invalides', () => {
  test('401 avec un jeton falsifié', async () => {
    const r = await api('GET', '/api/courses/inexistant-xyz', {
      jeton: 'ceci-nest-pas-un-jwt',
    });

    expect(r.statut).toBe(401);
  });
});
