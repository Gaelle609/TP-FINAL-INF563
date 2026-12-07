/**
 * Lot 4 - Tests API : authentification (F2)
 * Routes : POST /api/auth/inscription, POST /api/auth/connexion
 * Risque R9 (jeton JWT)
 * Oracle : cahier EF-AUT-01 a 04
 */
import { beforeEach, describe, expect, test } from 'vitest';
import { api, reinitialiser, DEMO } from '../helpers/api';

beforeEach(reinitialiser);

// ------------------------------------------------------------------ inscription passager
describe('POST /api/auth/inscription', () => {

  test('201 avec un compte valide', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: 'Paul Ngo', telephone: '+237677009999', motDePasse: 'motdepasse-1' },
    });
    expect(r.statut).toBe(201);
    expect(typeof r.donnees.id).toBe('string');
  });

  test('400 si nom invalide (commence par un chiffre)', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: '1Paul', telephone: '+237677009999', motDePasse: 'motdepasse-1' },
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.nom).toBeDefined();
  });

  test('400 si telephone invalide (sans indicatif)', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: 'Paul Ngo', telephone: '677009999', motDePasse: 'motdepasse-1' },
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.telephone).toBeDefined();
  });

  test('400 si mot de passe trop court (7 caracteres)', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: 'Paul Ngo', telephone: '+237677009999', motDePasse: 'abc123' },
    });
    expect(r.statut).toBe(400);
    expect(r.donnees.erreurs?.motDePasse).toBeDefined();
  });

  test('409 si telephone deja utilise par un passager de demo', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: 'Paul Ngo', telephone: DEMO.passagers[0].telephone, motDePasse: 'motdepasse-1' },
    });
    expect(r.statut).toBe(409);
  });

  test('409 si telephone deja utilise par un chauffeur de demo', async () => {
    const r = await api('POST', '/api/auth/inscription', {
      corps: { nom: 'Paul Ngo', telephone: DEMO.chauffeurs[0].telephone, motDePasse: 'motdepasse-1' },
    });
    expect(r.statut).toBe(409);
  });
});

// ------------------------------------------------------------------ connexion
describe('POST /api/auth/connexion', () => {

  test('200 avec { token, role, id } pour le passager de demo', async () => {
    const r = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.passagers[0].telephone, motDePasse: 'motdepasse-demo' },
    });
    expect(r.statut).toBe(200);
    expect(typeof r.donnees.token).toBe('string');
    expect(r.donnees.role).toBe('passager');
    expect(r.donnees.id).toBe(DEMO.passagers[0].id);
  });

  test('200 avec role admin pour le compte admin', async () => {
    const r = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.admin.telephone, motDePasse: DEMO.admin.motDePasse },
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.role).toBe('admin');
  });

  test('200 avec role chauffeur', async () => {
    const r = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.chauffeurs[0].telephone, motDePasse: 'motdepasse-demo' },
    });
    expect(r.statut).toBe(200);
    expect(r.donnees.role).toBe('chauffeur');
  });

  test('401 si mot de passe incorrect', async () => {
    const r = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.passagers[0].telephone, motDePasse: 'mauvais' },
    });
    expect(r.statut).toBe(401);
  });

  test('401 si telephone inconnu', async () => {
    const r = await api('POST', '/api/auth/connexion', {
      corps: { telephone: '+237699999999', motDePasse: 'motdepasse-demo' },
    });
    expect(r.statut).toBe(401);
  });

  test('400 si champs absents', async () => {
    const r = await api('POST', '/api/auth/connexion', { corps: {} });
    expect(r.statut).toBe(400);
  });
});

// ------------------------------------------------------------------ jeton JWT (R9, EF-AUT-03 et 04)
describe('jeton JWT - droits et expiration', () => {

  test('401 si jeton absent sur une route protegee', async () => {
    const r = await api('POST', '/api/courses', {
      corps: { depart: { lat: 4.05, lon: 9.77 }, arrivee: { lat: 4.06, lon: 9.78 } },
    });
    expect(r.statut).toBe(401);
  });

  test('401 si jeton invalide (chaine aleatoire)', async () => {
    const r = await api('POST', '/api/courses', {
      corps: { depart: { lat: 4.05, lon: 9.77 }, arrivee: { lat: 4.06, lon: 9.78 } },
      jeton: 'ceci-nest-pas-un-jwt',
    });
    expect(r.statut).toBe(401);
  });

  test('403 si mauvais role : chauffeur tente de creer une course', async () => {
    const r1 = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.chauffeurs[0].telephone, motDePasse: 'motdepasse-demo' },
    });
    const r = await api('POST', '/api/courses', {
      corps: { depart: { lat: 4.05, lon: 9.77 }, arrivee: { lat: 4.06, lon: 9.78 } },
      jeton: r1.donnees.token,
    });
    expect(r.statut).toBe(403);
  });

  // EF-AUT-04 : validite 2 heures. On note l'instant juste avant la connexion,
  // puis on verifie que exp est a cet instant + 7200 s (tolerance 5 s).
  // Une version correcte peut emettre ou non un claim iat : on ne l'utilise pas.
  test('ANO-JWT-EXP : le jeton porte une expiration a 2 heures', async () => {
    const avant = Math.floor(Date.now() / 1000); // secondes Unix
    const r1 = await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.passagers[0].telephone, motDePasse: 'motdepasse-demo' },
    });
    expect(r1.statut).toBe(200);
    // decoder le payload du JWT (partie 2, base64url)
    const parties = (r1.donnees.token as string).split('.');
    expect(parties.length).toBe(3);
    const payload = JSON.parse(Buffer.from(parties[1], 'base64url').toString('utf8'));
    // DEFAUT ATTENDU : aucun claim exp -> le jeton n'expire jamais
    expect(payload.exp).toBeDefined();
    // exp = instant d'emission + 7200 s, a 5 s pres
    expect(payload.exp).toBeGreaterThanOrEqual(avant + 7200 - 5);
    expect(payload.exp).toBeLessThanOrEqual(avant + 7200 + 5);
  });

  // ENF-SEC-02 : le secret de signature doit venir de JWT_SECRET, pas du code.
  // On forge un jeton signe avec le secret en dur trouve dans le code ('bendskin') :
  // une version corrigee (secret = JWT_SECRET de l'environnement) doit le refuser.
  test('ANO-JWT-SECRET : un jeton signe avec le secret du code est refuse (401)', async () => {
    const { SignJWT } = await import('jose');
    const jetonPiege = await new SignJWT({ role: 'passager', nom: 'Aicha Mbarga' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(DEMO.passagers[0].id)
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(new TextEncoder().encode('bendskin')); // secret en dur du code
    const r = await api('POST', '/api/courses', {
      corps: { depart: { lat: 4.05, lon: 9.77 }, arrivee: { lat: 4.06, lon: 9.78 } },
      jeton: jetonPiege,
    });
    // DEFAUT ATTENDU : le jeton est accepte (201) car le code signe avec 'bendskin'
    expect(r.statut).toBe(401);
  });
});

// ------------------------------------------------------------------ conformite journaux (ENF-CONF-01)
describe('ANO-CONF : journaux ne contiennent pas le mot de passe', async () => {
  test('le mot de passe ne doit pas apparaitre dans le journal applicatif', async () => {
    const mdp = 'motdepasse-demo';
    await api('POST', '/api/auth/connexion', {
      corps: { telephone: DEMO.passagers[0].telephone, motDePasse: mdp },
    });
    const journal = await api('GET', '/api/test/journal');
    const texte = JSON.stringify(journal.donnees);
    expect(texte).not.toContain(mdp);
  });
});
