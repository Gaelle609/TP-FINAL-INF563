import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  AdminPage,
  ConnexionPage,
  CoursePage,
  InscriptionChauffeurPage,
  NouvelleCoursePage,
  ProfilChauffeurPage,
} from './pages';

const PASSAGER = { telephone: '+237677000001', motDePasse: 'motdepasse-demo' };
const ADMIN = { telephone: '+237600000000', motDePasse: 'admin-bendskin-2026' };
const MOT_DE_PASSE_CHAUFFEUR = 'motdepasse-demo';
const CHAUFFEURS_DEMO: Record<string, string> = {
  'chf-1': '+237699000001',
  'chf-2': '+237699000002',
  'chf-3': '+237699000003',
  'chf-4': '+237699000004',
};
const DEPART = { lat: 4.0511, lon: 9.7679 };
const ARRIVEE = { lat: 4.0511 + 0.023383, lon: 9.7679 };

type JsonRecord = Record<string, unknown>;

async function postJson(
  request: APIRequestContext,
  url: string,
  data: unknown,
  expectedStatus: number,
  token?: string,
): Promise<unknown> {
  const response = await request.post(url, {
    data,
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
  });
  const text = await response.text();
  expect(response.status(), text).toBe(expectedStatus);
  const body: unknown = JSON.parse(text);
  return body;
}

function jsonRecord(value: unknown, description: string): JsonRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${description} : réponse JSON objet attendue`);
  }
  return Object.fromEntries(Object.entries(value));
}

function stringField(value: JsonRecord, field: string): string {
  const content = value[field];
  if (typeof content !== 'string') throw new Error(`champ ${field} absent ou invalide`);
  return content;
}

async function loginApi(request: APIRequestContext, telephone: string, motDePasse: string) {
  const body = jsonRecord(await postJson(request, '/api/auth/connexion', { telephone, motDePasse }, 200), 'connexion API');
  return stringField(body, 'token');
}

async function creerCoursePayee(request: APIRequestContext) {
  const jetonPassager = await loginApi(request, PASSAGER.telephone, PASSAGER.motDePasse);
  const courseCreee = jsonRecord(
    await postJson(request, '/api/courses', { depart: DEPART, arrivee: ARRIVEE }, 201, jetonPassager),
    'création de course',
  );
  const idCourse = stringField(courseCreee, 'id');
  const attribution = jsonRecord(
    await postJson(request, `/api/courses/${idCourse}/attribuer`, {}, 200, jetonPassager),
    'attribution',
  );
  const idChauffeur = stringField(attribution, 'chauffeurId');
  const telephoneChauffeur = CHAUFFEURS_DEMO[idChauffeur];
  if (!telephoneChauffeur) throw new Error(`chauffeur de démonstration inconnu : ${idChauffeur}`);
  const jetonChauffeur = await loginApi(request, telephoneChauffeur, MOT_DE_PASSE_CHAUFFEUR);

  await postJson(request, `/api/courses/${idCourse}/arriver`, {}, 200, jetonChauffeur);
  await postJson(request, `/api/courses/${idCourse}/demarrer`, {}, 200, jetonChauffeur);
  await postJson(request, `/api/courses/${idCourse}/terminer`, {
    trace: [DEPART, ARRIVEE],
    attenteSec: 0,
  }, 200, jetonChauffeur);
  await postJson(request, '/api/test/passerelle', { mode: 'ok', latenceMs: 0 }, 200);
  await postJson(request, `/api/courses/${idCourse}/payer`, { operateur: 'MTN' }, 200, jetonPassager);

  return { idCourse, idChauffeur };
}

async function connecter(page: Page, telephone: string, motDePasse: string, role: string) {
  const connexion = new ConnexionPage(page);
  await connexion.ouvrir();
  await connexion.connecter(telephone, motDePasse, role);
}

test.beforeEach(async ({ request }) => {
  await postJson(request, '/api/test/reset', {}, 200);
});

test('un chauffeur voit l’erreur liée au nom invalide sans autres champs invalides', async ({ page }) => {
  const inscription = new InscriptionChauffeurPage(page);
  await inscription.ouvrir();
  await inscription.remplir({
    nom: 'A',
    telephone: '+237699876543',
    motDePasse: 'motdepasse-1',
    permis: 'LT1234567',
    plaque: 'LT 123 AB',
    dateNaissance: '1995-06-15',
    anneeMoto: '2022',
  });
  await inscription.envoyer();

  await expect(page.getByTestId('erreur-nom')).toBeVisible();
  await expect(page.getByTestId('inscription-ok')).toHaveCount(0);
});

test('un passager commande et suit une course jusqu’au paiement avec le chauffeur assigné', async ({ page, browser }) => {
  await connecter(page, PASSAGER.telephone, PASSAGER.motDePasse, 'passager');
  const nouvelleCourse = new NouvelleCoursePage(page);
  await nouvelleCourse.ouvrir();
  await nouvelleCourse.commander(DEPART, ARRIVEE);
  const idCourse = page.url().split('/').at(-1);
  if (!idCourse) throw new Error('identifiant de course absent après la commande');

  const coursePassager = new CoursePage(page);
  await coursePassager.etat('DEMANDEE');
  const attribution = jsonRecord(await coursePassager.attribuer(), 'attribution');
  await coursePassager.etat('ACCEPTEE');
  const idChauffeur = stringField(attribution, 'chauffeurId');
  const telephoneChauffeur = CHAUFFEURS_DEMO[idChauffeur];
  if (!telephoneChauffeur) throw new Error(`chauffeur de démonstration inconnu : ${idChauffeur}`);

  const contexteChauffeur = await browser.newContext();
  try {
    const pageChauffeur = await contexteChauffeur.newPage();
    await connecter(pageChauffeur, telephoneChauffeur, MOT_DE_PASSE_CHAUFFEUR, 'chauffeur');
    const courseChauffeur = new CoursePage(pageChauffeur);
    await courseChauffeur.ouvrir(idCourse);
    await courseChauffeur.arriver();
    await courseChauffeur.demarrer();
    await courseChauffeur.terminer();
  } finally {
    await contexteChauffeur.close();
  }

  await coursePassager.ouvrir(idCourse);
  await coursePassager.etat('TERMINEE');
  await coursePassager.payer();
});

test('un passager note une course payée et retrouve son avis sur le profil du chauffeur', async ({ page, request }) => {
  const { idCourse, idChauffeur } = await creerCoursePayee(request);
  await connecter(page, PASSAGER.telephone, PASSAGER.motDePasse, 'passager');

  const course = new CoursePage(page);
  await course.ouvrir(idCourse);
  await course.etat('PAYEE');
  const commentaire = 'Parcours Playwright - avis de test';
  await course.noter(5, commentaire);

  const profil = new ProfilChauffeurPage(page);
  await profil.ouvrir(idChauffeur);
  await expect(page.getByTestId('liste-avis')).toContainText(commentaire);
});

test('un administrateur consulte les courses payées et les statistiques du back-office', async ({ page }) => {
  await connecter(page, ADMIN.telephone, ADMIN.motDePasse, 'admin');
  const admin = new AdminPage(page);
  await admin.ouvrir();
  await admin.filtrerParStatut('PAYEE');

  await expect(page.getByTestId('ligne-course')).toHaveCount(1);
  await expect(page.getByTestId('table-courses')).toContainText('Aïcha Mbarga');
  await expect(page.getByTestId('stat-nb')).toHaveText('1');
  await expect(page.getByTestId('stat-ca')).toHaveText('600');
});
